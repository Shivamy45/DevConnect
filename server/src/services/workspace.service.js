import { roomModel, connected, participants } from "./rooms.js";
import Room from "../models/room.model.js";
import User from "../models/user.model.js";
import { notify, readAlerts } from "./notification.service.js";
import { nanoid } from "nanoid";
import Project from "../models/project.model.js";
import Message from "../models/message.model.js";
import { transactional } from "../db/transaction.js";
import ApiError from "../utils/ApiError.js";
import { toProjectDTO } from "../dtos/project.dto.js";
import { toUserSummaryDTO } from "../dtos/user.dto.js";
import { projectPopulateOptions } from "./project.service.js";
import { messageInput, readInput } from "../validations/workspace.validation.js";

const senderFields = "publicId username name profilePic developerType";
const team = (id) => ({ $or: [{ owner: id }, { "members.userId": id }] });

export async function requireTeam(publicId, id) {
	const project = await roomModel(publicId).findOne({ publicId, ...team(id) });
	if (!project)
		throw new ApiError(
			403,
			publicId.startsWith("CHT_")
				? "Conversation unavailable"
				: "Project membership required",
		);
	return project;
}

function messageDTO(message, projectPublicId) {
	const {
		publicId,
		sequence,
		sender,
		content,
		links,
		createdAt,
		attachment,
		clientMessageId,
	} = message;
	return {
		publicId,
		projectPublicId,
		sequence,
		sender: toUserSummaryDTO(sender),
		content: content ?? "",
		links,
		createdAt,
		clientMessageId,
		attachment: attachment?.name ? { name: attachment.name, size: attachment.size } : null,
	};
}

function readThrough(project, id) {
	return project.owner.equals(id)
		? project.ownerReadThrough
		: (project.members.find((m) => m.userId.equals(id))?.readThrough ?? 0);
}

async function conversation(project, id) {
	const through = readThrough(project, id);
	const unreadCount = await Message.countDocuments({
		project: project._id,
		sender: { $ne: id },
		sequence: { $gt: through, $lte: project.chatSequence },
	});
	const peer =
		project.kind === "direct"
			? await User.findById(participants(project).find((p) => !p.equals(id))).select(
					senderFields,
				)
			: null;
	const latest = await Message.findOne({ project: project._id })
		.sort({ sequence: -1 })
		.select("content attachment.name createdAt")
		.lean();
	return {
		publicId: project.publicId,
		kind: project.kind || "project",
		memberCount: project.members.length + 1,
		peer: toUserSummaryDTO(peer),
		title: peer?.name || project.title || "Direct message",
		preview: latest?.content?.slice(0, 120) || latest?.attachment?.name || "",
		status: project.status,
		canSend: project.status !== "COMPLETED" && (await connected(project)),
		role: project.owner.equals(id) ? "owner" : "member",
		lastMessageAt: project.lastMessageAt ?? null,
		lastSequence: project.chatSequence,
		readThrough: through,
		unreadCount,
	};
}

export async function workspace(publicId, id) {
	const project = await requireTeam(publicId, id);
	const summary = await conversation(project, id);
	if (project.kind) {
		const users = await User.find({ _id: { $in: participants(project) } }).select(
			senderFields,
		);
		return { conversation: summary, participants: users.map(toUserSummaryDTO) };
	}
	await project.populate(projectPopulateOptions);
	return { project: toProjectDTO(project), conversation: summary };
}

export async function listConversations(id, { page, limit }) {
	const filter = team(id);
	const fields = {
		publicId: 1,
		kind: 1,
		owner: 1,
		"members.userId": 1,
		"members.readThrough": 1,
		ownerReadThrough: 1,
		chatSequence: 1,
		title: 1,
		status: 1,
		lastMessageAt: 1,
		createdAt: 1,
	};
	const [result] = await Project.aggregate([
		{ $match: filter },
		{ $project: fields },
		{
			$unionWith: {
				coll: Room.collection.name,
				pipeline: [{ $match: filter }, { $project: fields }],
			},
		},
		{ $set: { activity: { $ifNull: ["$lastMessageAt", "$createdAt"] } } },
		{
			$facet: {
				rows: [
					{ $sort: { activity: -1, _id: -1 } },
					{ $skip: (page - 1) * limit },
					{ $limit: limit },
				],
				count: [{ $count: "total" }],
			},
		},
	]);
	const projects = result.rows,
		total = result.count[0]?.total || 0;
	return {
		conversations: await Promise.all(projects.map((p) => conversation(p, id))),
		pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
	};
}

export async function history(publicId, id, { before, after, limit }) {
	const project = await requireTeam(publicId, id);
	const forward = after !== undefined;
	const sequence = { $lte: project.chatSequence };
	if (forward) sequence.$gt = after;
	if (before) sequence.$lt = before;
	const rows = await Message.find({ project: project._id, sequence })
		.sort({ sequence: forward ? 1 : -1 })
		.limit(limit + 1)
		.populate("sender", senderFields)
		.lean();
	const hasMore = rows.length > limit;
	if (hasMore) rows.pop();
	if (!forward) rows.reverse();
	return { messages: rows.map((row) => messageDTO(row, publicId)), hasMore };
}

export const markRead = transactional(async (publicId, id, input) => {
	const { through } = readInput.parse(input);
	const project = await requireTeam(publicId, id);
	if (through > project.chatSequence)
		throw new ApiError(400, "Read position exceeds message history");
	const isOwner = project.owner.equals(id);
	const filter = isOwner ? { owner: id } : { "members.userId": id };
	const field = isOwner ? "ownerReadThrough" : "members.$.readThrough";
	const updated = await roomModel(publicId).findOneAndUpdate(
		{ _id: project._id, ...filter },
		{ $max: { [field]: through } },
		{ returnDocument: "after", timestamps: false },
	);
	if (!updated)
		throw new ApiError(
			403,
			publicId.startsWith("CHT_")
				? "Conversation unavailable"
				: "Project membership required",
		);
	await readAlerts({
		...(project.kind
			? { type: "CHAT_MESSAGE", conversationPublicId: publicId }
			: { type: "MESSAGE", projectPublicId: publicId }),
		recipient: id,
		sequence: { $lte: through },
	});
	return conversation(updated, id);
});

const saveMessage = transactional(async (publicId, id, input, attachment) => {
	const project = await requireTeam(publicId, id);
	if (input.clientMessageId) {
		const previous = await Message.findOne({
			project: project._id,
			sender: id,
			clientMessageId: input.clientMessageId,
		}).populate("sender", senderFields);
		if (previous) return { created: false, message: messageDTO(previous, publicId) };
	}
	if (!(await connected(project))) throw new ApiError(403, "Reconnect to send messages");
	if (project.status === "COMPLETED")
		throw new ApiError(409, "Completed projects are read-only");
	const updated = await roomModel(publicId).findOneAndUpdate(
		{ _id: project._id },
		{ $inc: { chatSequence: 1 }, $currentDate: { lastMessageAt: true } },
		{ returnDocument: "after", timestamps: false },
	);
	const message = await Message.create({
		...input,
		publicId: "MSG_" + nanoid(12),
		project: project._id,
		sender: id,
		sequence: updated.chatSequence,
		attachment,
	});
	const reference = { messagePublicId: message.publicId, sequence: message.sequence };
	if (project.kind)
		await notify("CHAT_MESSAGE", id, participants(project), null, {
			...reference,
			conversationPublicId: publicId,
			conversationTitle: project.title,
		});
	else await notify("MESSAGE", id, participants(project), project, reference);
	await message.populate("sender", senderFields);
	return { created: true, message: messageDTO(message, publicId) };
});

export async function sendMessage(publicId, id, body, attachment, publish) {
	const input = messageInput.parse(body);
	if (!input.content && !input.links.length && !attachment)
		throw new ApiError(400, "Message is empty");
	const result = await saveMessage(publicId, id, input, attachment);
	if (result.created && publish)
		await publish(publicId, result.message).catch(() =>
			console.error("Live delivery failed. Message saved."),
		);
	return result;
}

export async function download(publicId, id, messageId) {
	const project = await requireTeam(publicId, id);
	const message = await Message.findOne({
		project: project._id,
		publicId: messageId,
	}).select("+attachment.bytes");
	if (!message?.attachment?.bytes) throw new ApiError(404, "Attachment not found");
	return message.attachment;
}
