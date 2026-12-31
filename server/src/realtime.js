import Project from "./models/project.model.js";
import Room from "./models/room.model.js";
import { onInboxChange, liveAlerts } from "./services/notification.service.js";
import { originAllowed } from "./config/environment.js";
import { createServer } from "node:http";
import { Server } from "socket.io";
import cookieParser from "cookie-parser";
import { ZodError } from "zod";
import app from "./app.js";
import { resolveSession } from "./middlewares/auth.middleware.js";
import { projectKey, messageInput, readInput } from "./validations/workspace.validation.js";
import { requireTeam, sendMessage, markRead } from "./services/workspace.service.js";
import { roomModel } from "./services/rooms.js";
import User from "./models/user.model.js";
import ApiError from "./utils/ApiError.js";

function allowRequest(req, done) {
	done(null, !app.locals.draining && originAllowed(req));
}

export function createChatServer() {
	const server = createServer(app);
	const io = new Server(server, {
		transports: ["websocket"],
		allowRequest,
		maxHttpBufferSize: 32768,
		serveClient: false,
	});
	io.engine.use(cookieParser());
	io.use(async (socket, next) => {
		try {
			const session = await resolveSession(socket.request.cookies.token);
			if (!session) return next(new Error("Unauthorized"));
			socket.data = {
				id: String(session.user._id),
				sid: session.sessionId,
				expiresAt: session.expiresAt,
			};
			next();
		} catch {
			next(new Error("Unable to verify session"));
		}
	});

	async function activeSockets(sockets) {
		if (!sockets.length) return [];
		const users = await User.find({ _id: { $in: sockets.map((s) => s.data.id) } })
			.select("refreshTokens.publicId refreshTokens.expiresAt")
			.lean();
		const sessions = new Map(users.map((u) => [String(u._id), u.refreshTokens]));
		return sockets.filter((socket) => {
			const { id, sid, expiresAt } = socket.data;
			if (
				expiresAt <= Date.now() ||
				!sessions.get(id)?.some((s) => s.publicId === sid && s.expiresAt > Date.now())
			) {
				socket.disconnect(true);

				return false;
			}
			return true;
		});
	}

	const stop = onInboxChange(async (recipients, created) => {
		const sockets = await io.in(recipients.map((id) => "inbox:" + id)).fetchSockets();
		if (!sockets.length) return;
		const ids = [...new Set(sockets.map((s) => s.data.id))];
		const updates = await liveAlerts(ids, created);
		for (const socket of await activeSockets(sockets)) {
			const { notifications, unreadCount } = updates.get(socket.data.id);
			for (const notification of notifications)
				socket.emit("notification:new", { notification, unreadCount });
			socket.emit("notifications:updated", { unreadCount });
		}
	});
	server.once("close", stop);

	async function deliver(publicId, message) {
		const sockets = await io.in(publicId).fetchSockets();
		if (!sockets.length) return;
		const project = await roomModel(publicId)
			.findOne({ publicId })
			.select("owner members.userId")
			.lean();
		const team = new Set(
			project ? [project.owner, ...project.members.map((m) => m.userId)].map(String) : [],
		);
		for (const socket of await activeSockets(sockets)) {
			const id = socket.data.id;
			if (!team.has(id)) {
				socket.leave(publicId);
				socket.emit("workspace:revoked", { projectPublicId: publicId });
			} else if (message && socket.rooms.has(publicId)) socket.emit("message:new", message);
		}
	}
	app.set("accountRemoved", async (id, { removed, touched }) => {
		io.in("inbox:" + id).disconnectSockets(true);
		for (const publicId of removed) await deliver(publicId);
		for (const Model of [Project, Room]) {
			const affected = await Model.find({ _id: { $in: touched } }).select("publicId");
			for (const { publicId } of affected)
				io.to(publicId).emit("history:changed", { projectPublicId: publicId });
		}
	});
	app.set("workChanged", (ids) => io.to(ids.map((id) => "inbox:" + id)).emit("work:changed"));
	app.set("publishMessage", deliver);
	io.on("connection", (socket) => {
		socket.join("inbox:" + socket.data.id);
		const expiry = setTimeout(
			() => socket.disconnect(true),
			socket.data.expiresAt - Date.now(),
		);
		socket.on("disconnect", () => clearTimeout(expiry));
		let remaining = 90,
			resetAt = Date.now() + 60000;
		function handle(event, schema, operation) {
			socket.on(event, async (payload, ack) => {
				const reply = typeof ack === "function" ? ack : () => {};
				try {
					if (Date.now() >= resetAt) {
						remaining = 90;
						resetAt = Date.now() + 60000;
					}
					if (--remaining < 0) throw new ApiError(429, "Too many events");
					const { projectPublicId, ...input } = schema.parse(payload);
					const session = await resolveSession(socket.request.cookies.token);
					if (!session) throw new ApiError(401, "Unauthorized");
					const data = await operation(projectPublicId, session.user._id, input);
					reply({ success: true, data });
				} catch (error) {
					const status =
						error instanceof ZodError
							? 400
							: error instanceof ApiError
								? error.statusCode
								: 500;
					if (status === 500) console.error("Chat event failed", event, error.name);
					reply({
						success: false,
						status,
						message:
							status === 500
								? "Chat unavailable"
								: status === 400
									? "Invalid request"
									: error.message,
					});
					if (status === 401) socket.disconnect(true);
				}
			});
		}
		handle("workspace:join", projectKey, async (publicId, id) => {
			const project = await requireTeam(publicId, id);
			await socket.join(publicId);
			return { projectPublicId: publicId, lastSequence: project.chatSequence };
		});
		handle("workspace:leave", projectKey, async (publicId) => {
			await socket.leave(publicId);
			return { projectPublicId: publicId };
		});
		handle("message:send", projectKey.extend(messageInput.shape), (publicId, id, input) =>
			sendMessage(publicId, id, input, undefined, deliver),
		);
		handle("message:read", projectKey.extend(readInput.shape), markRead);
	});
	return { server, io };
}
