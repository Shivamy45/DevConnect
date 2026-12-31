import { createConnection } from "node:net";
import ApiError from "../utils/ApiError.js";

// Only a local clamd socket receives private workspace files.
export async function scanAttachment(bytes, env = process.env) {
	const path = env.CLAMAV_SOCKET;
	const unavailable = () => new ApiError(503, "Attachment scanning is unavailable");
	if (!path) {
		if (env.NODE_ENV === "production") throw unavailable();
		return;
	}
	await new Promise((resolve, reject) => {
		const socket = createConnection({ path });
		const deadline = setTimeout(() => socket.destroy(), 5000);
		let response = "";
		socket.on("connect", () => {
			const length = Buffer.alloc(4);
			length.writeUInt32BE(bytes.length);
			socket.write("zINSTREAM\0");
			socket.write(length);
			socket.write(bytes);
			socket.write(Buffer.alloc(4));
		});
		socket.on("data", (chunk) => {
			response += chunk.toString();
			if (response.length > 1024) {
				socket.destroy();
				return;
			}
			if (!response.includes("\0")) return;
			if (response === "stream: OK\0") resolve();
			else if (response.endsWith(" FOUND\0"))
				reject(new ApiError(400, "Unsafe attachment"));
			else reject(unavailable());
			socket.destroy();
		});
		socket.on("error", () => reject(unavailable()));
		socket.on("close", () => {
			clearTimeout(deadline);
			reject(unavailable());
		});
	});
}
