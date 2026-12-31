import { startRoom } from "../services/rooms.js";
import { scanAttachment } from "../services/attachmentScan.js";
import * as chat from "../services/workspace.service.js";
import * as schema from "../validations/workspace.validation.js";
import ApiError from "../utils/ApiError.js";

export async function list(req, res) {
	const data = await chat.listConversations(req.user._id, schema.listQuery.parse(req.query));
	res.json({ success: true, data });
}
export async function open(req, res) {
	const publicId =
		req.params.publicId ??
		(req.body?.kind
			? await startRoom(req.user._id, schema.createRoom.parse(req.body))
			: schema.projectKey.parse(req.body).projectPublicId);
	const data = await chat.workspace(publicId, req.user._id);
	res.json({ success: true, data });
}
export async function history(req, res) {
	const data = await chat.history(
		req.params.publicId,
		req.user._id,
		schema.historyQuery.parse(req.query),
	);
	res.json({ success: true, data });
}
export async function read(req, res) {
	const conversation = await chat.markRead(req.params.publicId, req.user._id, req.body);
	res.json({ success: true, data: { conversation } });
}

async function attachment(file) {
	if (!file) return;
	const { originalname: name, size, buffer: bytes } = file;
	const ext = name.split(".").pop().toLowerCase();
	const signatures = {
		png: "89504e470d0a1a0a",
		jpg: "ffd8ff",
		jpeg: "ffd8ff",
		pdf: "255044462d",
	};
	const valid = Object.hasOwn(signatures, ext)
		? bytes.subarray(0, signatures[ext].length / 2).toString("hex") === signatures[ext]
		: ext === "txt" && !bytes.includes(0);
	if (!size || !valid || !/^[-a-zA-Z0-9_ ][-a-zA-Z0-9_ .]{0,110}\.[a-zA-Z]+$/.test(name))
		throw new ApiError(400, "Use a PNG, JPEG, PDF or text file with a simple filename");
	await scanAttachment(bytes);
	return { name, size, bytes };
}

export async function send(req, res) {
	const result = await chat.sendMessage(
		req.params.publicId,
		req.user._id,
		req.body,
		await attachment(req.file),
		req.app.get("publishMessage"),
	);
	res.status(result.created ? 201 : 200).json({ success: true, data: result });
}

export async function download(req, res) {
	const { publicId, messageId } = schema.attachmentParams.parse(req.params);
	const file = await chat.download(publicId, req.user._id, messageId);
	res
		.attachment(file.name)
		.set({
			"Content-Type": "application/octet-stream",
			"X-Content-Type-Options": "nosniff",
		})
		.send(Buffer.from(file.bytes));
}
