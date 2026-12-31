import * as account from "../services/account.service.js";
import { clearSession } from "./auth.controller.js";

export async function forgot(req, res) {
	await account.requestReset(req.body.email);
	res.status(202).json({
		success: true,
		message: "If the account exists, check your email for a reset code.",
		data: null,
	});
}
export async function reset(req, res) {
	await account.resetPassword(req.body);
	res.json({ success: true, message: "Password reset. Sign in again.", data: null });
}
export async function change(req, res) {
	await account.changePassword(req.user._id, req.body);
	clearSession(res);
	res.json({ success: true, message: "Password changed. Sign in again.", data: null });
}
export async function remove(req, res) {
	const change = await account.deleteAccount(req.user._id, req.body.password);
	await req.app
		.get("accountRemoved")?.(req.user._id, change)
		.catch(() => console.error("Live account cleanup failed"));
	clearSession(res);
	res.json({ success: true, message: "Account deleted", data: null });
}
export async function listSessions(req, res) {
	const sessions = await account.sessions(req.user._id, req.sessionId);
	res.json({ success: true, data: { sessions } });
}
export async function revokeSessions(req, res) {
	const id = req.params.publicId === "current" ? req.sessionId : req.params.publicId;
	await account.revoke(req.user._id, id);
	if (!id || id === req.sessionId) clearSession(res);
	res.json({ success: true, message: "Signed out", data: null });
}
