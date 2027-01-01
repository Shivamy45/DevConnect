import Room from "../models/room.model.js";
import Message from "../models/message.model.js";
import { removeAlerts } from "./notification.service.js";
import bcrypt from "bcrypt";
import { randomBytes } from "node:crypto";
import nodemailer from "nodemailer";
import User from "../models/user.model.js";
import Project from "../models/project.model.js";
import Request from "../models/collaborationRequest.model.js";
import Connection from "../models/connection.model.js";
import ApiError from "../utils/ApiError.js";
import { transactional } from "../db/transaction.js";
import { digest } from "./auth.service.js";
import { deleteAvatar } from "./avatar.service.js";
import { recalculateProjectStatus } from "./project.service.js";

const checkPassword = async (id, password) => {
	const user = await User.findById(id).select("+password");
	if (!user || !(await bcrypt.compare(password, user.password)))
		throw new ApiError(401, "Incorrect password");
	return user;
};

async function replacePassword(filter, newPassword) {
	const password = await bcrypt.hash(newPassword, 10);
	const result = await User.updateOne(filter, {
		$set: { password, refreshTokens: [] },
		$unset: { resetHash: 1, resetExpiresAt: 1, resetSentAt: 1 },
	});
	if (!result.matchedCount)
		throw new ApiError(400, "Password change expired or already used");
}

export async function changePassword(id, { currentPassword, newPassword }) {
	const user = await checkPassword(id, currentPassword);
	if (currentPassword === newPassword) throw new ApiError(400, "Choose a different password");
	await replacePassword({ _id: id, password: user.password }, newPassword);
}

export async function requestReset(email) {
	const { SMTP_URL, MAIL_FROM, BREVO_API_KEY } = process.env;
	if ((!SMTP_URL && !BREVO_API_KEY) || !MAIL_FROM)
		throw new ApiError(503, "Password recovery email is unavailable");
	const token = randomBytes(32).toString("base64url");
	const resetHash = digest(token);
	const result = await User.updateOne(
		{
			email,
			$or: [
				{ resetSentAt: { $exists: false } },
				{ resetSentAt: { $lt: new Date(Date.now() - 60000) } },
			],
		},
		{
			$set: {
				resetHash,
				resetExpiresAt: new Date(Date.now() + 900000),
				resetSentAt: new Date(),
			},
		},
	);
	if (!result.matchedCount) return;
	void sendReset({ SMTP_URL, MAIL_FROM, BREVO_API_KEY, email, token, resetHash }).catch(() =>
		console.error("Reset code cleanup failed"),
	);
}

async function sendReset({ SMTP_URL, MAIL_FROM, BREVO_API_KEY, email, token, resetHash }) {
	try {
		const subject = "Reset your DevConnect password";
		const text = "Your DevConnect password reset code expires in 15 minutes.\n\n" + token +
			"\n\nIf you did not request this, ignore this email.";
		if (BREVO_API_KEY?.trim()) {
			const response = await fetch("https://api.brevo.com/v3/smtp/email", {
				method: "POST",
				headers: { "api-key": BREVO_API_KEY, "Content-Type": "application/json" },
				body: JSON.stringify({
					sender: { name: "DevConnect", email: MAIL_FROM },
					to: [{ email }], subject, textContent: text,
				}),
				redirect: "error",
				signal: AbortSignal.timeout(15000),
			});
			if (!response.ok) throw new Error("Email delivery failed");
		} else {
			await nodemailer.createTransport({
				url: SMTP_URL,
				requireTLS: process.env.NODE_ENV === "production",
				connectionTimeout: 10000,
				greetingTimeout: 10000,
				socketTimeout: 15000,
			}).sendMail({ from: MAIL_FROM, to: email, subject, text });
		}
	} catch {
		await User.updateOne(
			{ resetHash },
			{ $unset: { resetHash: 1, resetExpiresAt: 1, resetSentAt: 1 } },
		);
		console.error("Password reset email delivery failed");
	}
}

export async function resetPassword({ token, newPassword }) {
	const resetHash = digest(token);
	const user = await User.findOne({
		resetHash,
		resetExpiresAt: { $gt: new Date() },
	}).select("_id");
	if (!user) throw new ApiError(400, "Invalid or expired reset code");
	await replacePassword(
		{ _id: user._id, resetHash, $expr: { $gt: ["$resetExpiresAt", "$$NOW"] } },
		newPassword,
	);
}

export async function sessions(id, current) {
	const user = await User.findById(id).select("refreshTokens");
	if (!user) throw new ApiError(401, "Sign in again");
	return user.refreshTokens
		.filter((s) => s.publicId && s.expiresAt > new Date())
		.map(({ publicId, deviceInfo, createdAt, updatedAt, expiresAt }) => ({
			publicId,
			deviceInfo,
			createdAt,
			updatedAt,
			expiresAt,
			current: publicId === current,
		}));
}

export async function revoke(id, publicId) {
	const result = await User.updateOne(
		publicId ? { _id: id, "refreshTokens.publicId": publicId } : { _id: id },
		publicId ? { $pull: { refreshTokens: { publicId } } } : { $set: { refreshTokens: [] } },
	);
	if (!result.matchedCount) throw new ApiError(404, "Session not found");
}

const removeAccount = transactional(async (id, passwordHash) => {
	const user = await User.findOneAndDelete({ _id: id, password: passwordHash });
	if (!user) throw new ApiError(409, "Sign in again");
	const projects = await Project.find({ owner: id }).select("publicId");
	const rooms = await Room.find({
		$or: [{ owner: id }, { kind: "direct", "members.userId": id }],
	}).select("publicId");
	const owned = projects.map((p) => p._id);
	const deletedRooms = rooms.map((r) => r._id);
	const touched = await Message.distinct("project", { sender: id });
	await Message.deleteMany({
		$or: [{ project: { $in: [...owned, ...deletedRooms] } }, { sender: id }],
	});
	await Request.deleteMany({ projectId: { $in: owned } });
	await Project.deleteMany({ owner: id });
	await Room.deleteMany({ _id: { $in: deletedRooms } });
	await Room.updateMany({ "members.userId": id }, { $pull: { members: { userId: id } } });
	for (const key of touched) {
		const last = await Message.findOne({ project: key })
			.sort({ sequence: -1 })
			.select("createdAt");
		const update = { $set: { lastMessageAt: last?.createdAt ?? null } };
		await Project.updateOne({ _id: key }, update, { timestamps: false });
		await Room.updateOne({ _id: key }, update, { timestamps: false });
	}
	for (const project of await Project.find({ "members.userId": id }).select("+board")) {
		project.unassign(user.publicId);
		project.members = project.members.filter((m) => !m.userId.equals(id));
		recalculateProjectStatus(project);
		await project.save();
	}
	await removeAlerts({
		$or: [
			{ recipient: id },
			{ actor: id },
			{ projectPublicId: { $in: projects.map((p) => p.publicId) } },
			{ conversationPublicId: { $in: rooms.map((r) => r.publicId) } },
		],
	});

	await Request.deleteMany({ $or: [{ senderId: id }, { receiverId: id }] });
	await Connection.deleteMany({ $or: [{ sender: id }, { receiver: id }] });
	return {
		avatar: user.profilePic?.publicId,
		removed: [...projects, ...rooms].map((r) => r.publicId),
		touched,
	};
});

export async function deleteAccount(id, password) {
	const user = await checkPassword(id, password);
	const { avatar, removed, touched } = await removeAccount(id, user.password);
	if (avatar) await deleteAvatar(avatar).catch(() => console.error("Avatar cleanup failed"));
	return { removed, touched };
}
