import "../models/room.model.js";
import { ensureCatalog } from "../services/catalog.js";
import mongoose from "mongoose";
import "../models/notification.model.js";
import "../models/message.model.js";
import "../models/connection.model.js";
import "../models/collaborationRequest.model.js";
import "../models/project.model.js";
import "../models/user.model.js";
import "../models/skill.model.js";

export default async function connectDatabase() {
	await mongoose.connect(process.env.MONGO_URI, {
		serverSelectionTimeoutMS: 5000,
		connectTimeoutMS: 5000,
		maxPoolSize: 30,
		waitQueueTimeoutMS: 5000,
		socketTimeoutMS: 30000,
		bufferCommands: false,
	});
	const hello = await mongoose.connection.db.admin().command({ hello: 1 });
	if (!hello.setName && hello.msg !== "isdbgrid") {
		const error = new Error("Transaction support required");
		error.code = "REPLICA_REQUIRED";
		throw error;
	}
	await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
	await ensureCatalog();
}
