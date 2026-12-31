import { nanoid } from "nanoid";
import Room from "../models/room.model.js";
import Project from "../models/project.model.js";
import User from "../models/user.model.js";
import Connection from "../models/connection.model.js";
import { transactional } from "../db/transaction.js";
import { lockAccounts } from "./accountLock.js";
import { notify } from "./notification.service.js";
import ApiError from "../utils/ApiError.js";

export const roomModel = (id) => (id.startsWith("CHT_") ? Room : Project);
export const participants = (room) => [room.owner, ...room.members.map((m) => m.userId)];
export function pairFilter(a, b) {
	return {
		$or: [
			{ sender: a, receiver: b },
			{ sender: b, receiver: a },
		],
	};
}
export async function connected(room) {
	if (room.kind !== "direct") return true;
	return !!(await Connection.exists({
		...pairFilter(room.owner, room.members[0].userId),
		status: "accepted",
	}));
}
export const startRoom = transactional(async (id, { kind, title, participants: ids }) => {
	const peers = await User.find({ publicId: { $in: ids }, _id: { $ne: id } }).select("_id");
	if (peers.length !== ids.length)
		throw new ApiError(400, "Choose distinct contacts other than yourself");
	const members = peers.map((p) => p._id);
	await lockAccounts(id, ...members);
	const links = await Connection.find({
		status: "accepted",
		$or: [
			{ sender: id, receiver: { $in: members } },
			{ receiver: id, sender: { $in: members } },
		],
	}).select("sender receiver");
	const contacts = new Set(
		links.map((link) => String(link.sender.equals(id) ? link.receiver : link.sender)),
	);
	if (members.some((m) => !contacts.has(String(m))))
		throw new ApiError(403, "Choose accepted connections");
	const pairKey =
		kind === "direct" ? [id, ...members].map(String).sort().join(":") : undefined;
	if (pairKey) {
		const existing = await Room.findOne({ pairKey });
		if (existing) return existing.publicId;
	}
	const room = await Room.create({
		publicId: "CHT_" + nanoid(12),
		kind,
		title,
		pairKey,
		owner: id,
		members: members.map((userId) => ({ userId })),
	});
	if (kind === "group")
		await notify("GROUP_ADDED", id, members, null, {
			conversationPublicId: room.publicId,
			conversationTitle: title,
		});
	return room.publicId;
});
