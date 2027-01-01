import Connection from "../models/connection.model.js";
import CollaborationRequest from "../models/collaborationRequest.model.js";
import { nanoid } from "nanoid";
import Notification, { titles } from "../models/notification.model.js";
import { toUserSummaryDTO } from "../dtos/user.dto.js";
import { afterCommit, transactional } from "../db/transaction.js";
import ApiError from "../utils/ApiError.js";

const requestTypes = ["CONNECTION_REQUEST", "APPLICATION_RECEIVED", "INVITATION_RECEIVED"];
const listeners = new Set();
export function onInboxChange(listener) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

function changed(recipients, created = []) {
	const ids = [...new Set(recipients.map(String))];
	if (ids.length)
		afterCommit(() => Promise.all([...listeners].map((listener) => listener(ids, created))));
}

const withActor = (query) =>
	query
		.populate({
			path: "actor",
			select: "publicId username name developerType profilePic",
		})
		.lean();

// Read state and request state are independent. Resolve a page in two batched
// lookups at most, including requests handled from another device.
async function withDecisions(rows) {
	const connections = rows.filter((r) => r.type === "CONNECTION_REQUEST" && r.connectionPublicId);
	const collaborations = rows.filter(
		(r) => ["APPLICATION_RECEIVED", "INVITATION_RECEIVED"].includes(r.type) && r.requestPublicId,
	);
	async function statuses(model, alerts, key, receiver) {
		if (!alerts.length) return;
		const records = await model
			.find({
				publicId: { $in: alerts.map((r) => r[key]) },
			})
			.select("publicId status " + receiver + (model === CollaborationRequest ? " message" : ""))
			.lean();
		const byId = new Map(records.map((r) => [r.publicId, r]));
		for (const alert of alerts) {
			const record = byId.get(alert[key]);
			if (record && String(record[receiver]) === String(alert.recipient)) {
				alert.requestStatus = record.status.toLowerCase();
				if (alert.requestStatus === "pending") alert.requestMessage = record.message;
			}
		}
	}
	await Promise.all([
		statuses(Connection, connections, "connectionPublicId", "receiver"),
		statuses(CollaborationRequest, collaborations, "requestPublicId", "receiverId"),
	]);
	return rows;
}

function dto(row) {
	const actor = toUserSummaryDTO(row.actor);
	const title = titles[row.type];
	const name = actor?.name ?? "Deleted user";
	const project = row.projectPublicId
		? { publicId: row.projectPublicId, title: row.projectTitle }
		: null;
	return {
		publicId: row.publicId,
		type: row.type,
		actor,
		project,
		title,
		conversationPublicId: row.conversationPublicId,
		message: [name, title, project?.title || row.conversationTitle].filter(Boolean).join(" · "),
		connectionPublicId: row.connectionPublicId,
		requestPublicId: row.requestPublicId,
		requestStatus: row.requestStatus,
		requestMessage: row.requestMessage,
		messagePublicId: row.messagePublicId,
		sequence: row.sequence,
		isRead: !!row.readAt,
		readAt: row.readAt,
		createdAt: row.createdAt,
	};
}

export async function notify(type, actor, recipients, project, reference = {}) {
	const ids = [...new Set(recipients.map(String))].filter((id) => id !== String(actor));
	if (!ids.length) return;
	const rows = await Notification.insertMany(
		ids.map((recipient) => ({
			publicId: "NTF_" + nanoid(12),
			recipient,
			actor,
			type,
			projectPublicId: project?.publicId,
			projectTitle: project?.title,
			...reference,
		})),
	);
	changed(
		requestTypes.includes(type) ? [...ids, actor] : ids,
		rows.map((row) => row.publicId),
	);
}

export async function removeAlerts(filter) {
	const recipients = await Notification.distinct("recipient", filter);
	if (!recipients.length) return;
	const senders = await Notification.distinct("actor", {
		$and: [filter, { type: { $in: requestTypes } }],
	});
	await Notification.deleteMany(filter);
	changed([...recipients, ...senders]);
}

export async function readAlerts(filter) {
	const unread = { ...filter, readAt: null };
	const recipients = await Notification.distinct("recipient", unread);
	if (!recipients.length) return 0;
	const result = await Notification.updateMany(unread, { $set: { readAt: new Date() } });
	changed(recipients);
	return result.modifiedCount;
}

export async function resolveAlerts(filter) {
	// A decision still changes the inbox when the recipient already opened the alert.
	if (!(await readAlerts(filter))) changed([filter.recipient]);
}

export function unreadCount(recipient) {
	return Notification.countDocuments({ recipient, readAt: null });
}

export async function liveAlerts(recipients, created) {
	const updates = new Map(recipients.map((id) => [id, { notifications: [], unreadCount: 0 }]));
	const ids = recipients.map((id) => Notification.schema.path("recipient").cast(id));
	const [rows, counts] = await Promise.all([
		created.length
			? withActor(Notification.find({ recipient: { $in: ids }, publicId: { $in: created } }))
			: [],
		Notification.aggregate([
			{ $match: { recipient: { $in: ids }, readAt: null } },
			{ $group: { _id: "$recipient", total: { $sum: 1 } } },
		]),
	]);
	for (const row of await withDecisions(rows))
		updates.get(String(row.recipient)).notifications.push(dto(row));
	for (const row of counts) updates.get(String(row._id)).unreadCount = row.total;
	return updates;
}

// Page both request collections together so a busy category cannot hide older requests.
// Only populate the visible page, and never expose a recipient's notification or read state.
export async function sentRequests(sender, { page, limit }) {
	const sort = { createdAt: -1, _id: -1 };
	const take = page * limit + 1;
	const rows = await CollaborationRequest.aggregate([
		{ $match: { senderId: sender, status: "PENDING" } },
		{ $sort: sort },
		{ $limit: take },
		{ $project: { publicId: 1, type: 1, receiverId: 1, projectId: 1, createdAt: 1 } },
		{
			$unionWith: {
				coll: Connection.collection.name,
				pipeline: [
					{ $match: { sender, status: "pending" } },
					{ $sort: sort },
					{ $limit: take },
					{
						$project: {
							publicId: 1,
							type: { $literal: "CONNECTION" },
							receiverId: "$receiver",
							createdAt: 1,
						},
					},
				],
			},
		},
		{ $sort: sort },
		{ $skip: (page - 1) * limit },
		{ $limit: limit + 1 },
	]);
	const visible = rows.slice(0, limit);
	await CollaborationRequest.populate(visible, [
		{ path: "receiverId", select: "publicId username name profilePic developerType" },
		{ path: "projectId", select: "publicId title" },
	]);
	return {
		requests: visible.map(({ publicId, type, receiverId, projectId, createdAt }) => ({
			publicId,
			type,
			createdAt,
			receiver: toUserSummaryDTO(receiverId),
			project: projectId ? { publicId: projectId.publicId, title: projectId.title } : null,
		})),
		pagination: { page, limit, hasMore: rows.length > limit },
	};
}

export async function inbox(recipient, { page, limit, unread, type }) {
	const filter = { recipient };
	if (unread) filter.readAt = null;
	if (type) filter.type = type;
	const [rows, total, count] = await Promise.all([
		withActor(
			Notification.find(filter)
				.sort({ createdAt: -1, _id: -1 })
				.skip((page - 1) * limit)
				.limit(limit),
		),
		Notification.countDocuments(filter),
		unreadCount(recipient),
	]);
	return {
		notifications: (await withDecisions(rows)).map(dto),
		unreadCount: count,
		pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
	};
}

export const markOne = transactional(async (recipient, publicId) => {
	const row = await Notification.findOne({ recipient, publicId });
	if (!row) throw new ApiError(404, "Notification not found");
	if (!row.readAt) {
		row.readAt = new Date();
		await row.save();
		changed([recipient]);
	}
	return {
		publicId,
		isRead: true,
		readAt: row.readAt,
		unreadCount: await unreadCount(recipient),
	};
});

export const markAll = transactional(async (recipient) => {
	const modifiedCount = await readAlerts({ recipient });
	return { modifiedCount, unreadCount: await unreadCount(recipient) };
});
