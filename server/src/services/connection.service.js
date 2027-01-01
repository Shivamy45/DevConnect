import { relationshipPage } from "./relationshipPage.js";
import { notify, resolveAlerts, removeAlerts } from "./notification.service.js";
import { lockAccounts } from "./accountLock.js";
import { transactional } from "../db/transaction.js";
import connectionModel from "../models/connection.model.js";
import { nanoid } from "nanoid";
import userModel from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";
import { toConnectionDTO, toConnectionStatusDTO } from "../dtos/connection.dto.js";

const connectionUserPopulate = [
	{
		path: "sender",
		select: "publicId username name profilePic developerType",
	},
	{
		path: "receiver",
		select: "publicId username name profilePic developerType",
	},
];

export const createConnectionRequest = transactional(
	async (senderId, receiverPublicId) => {
		const receiver = await userModel.findOne({
			publicId: receiverPublicId,
		});
		if (!receiver || senderId.equals(receiver._id)) {
			throw new ApiError(400, "Connection cannot be sent");
		}

		await lockAccounts(senderId, receiver._id);
		const alreadyFound = await connectionModel.findOne({
			$or: [
				{ sender: senderId, receiver: receiver._id },
				{ receiver: senderId, sender: receiver._id },
			],
		});
		if (alreadyFound) {
			if (alreadyFound.status === "accepted") {
				throw new ApiError(409, "Connection already present");
			}
			if (alreadyFound.status === "pending") {
				throw new ApiError(409, "Connection still pending");
			}
			if (alreadyFound.status === "rejected") {
				throw new ApiError(409, "Connection rejected");
			}
			if (alreadyFound.status === "cancelled") {
				alreadyFound.sender = senderId;
				alreadyFound.receiver = receiver._id;
				alreadyFound.status = "pending";
				await alreadyFound.save();
				await notify("CONNECTION_REQUEST", senderId, [receiver._id], null, {
					connectionPublicId: alreadyFound.publicId,
				});
				return {
					connection: toConnectionStatusDTO(alreadyFound),
				};
			}
		}
		const connection = await connectionModel.create({
			publicId: "CON_" + nanoid(12),
			sender: senderId,
			receiver: receiver._id,
		});
		await notify("CONNECTION_REQUEST", senderId, [receiver._id], null, {
			connectionPublicId: connection.publicId,
		});
		return {
			connection: toConnectionStatusDTO(connection),
		};
	},
);

async function saveDecision(connection) {
	const connectionPublicId = connection.publicId;
	await connection.save();
	if (connection.status === "cancelled") {
		await removeAlerts({ connectionPublicId });
	} else {
		await resolveAlerts({ connectionPublicId, recipient: connection.receiver });
		await notify(
			connection.status === "accepted" ? "CONNECTION_ACCEPTED" : "CONNECTION_REJECTED",
			connection.receiver,
			[connection.sender],
			null,
			{ connectionPublicId },
		);
	}
}

export const updateConnectionRequestAccepted = transactional(
	async (receiverId, connectionPublicId) => {
		const connection = await connectionModel.findOne({
			publicId: connectionPublicId,
		});
		if (!connection) {
			throw new ApiError(404, "Connection request not found");
		}
		if (!connection.receiver.equals(receiverId)) {
			throw new ApiError(
				403,
				"You are not authorized to accept this connection request.",
			);
		}
		if (connection.status === "accepted") {
			throw new ApiError(409, "Connection already accepted");
		}
		if (connection.status === "rejected") {
			throw new ApiError(409, "Connection already rejected");
		}
		if (connection.status === "cancelled") {
			throw new ApiError(409, "Connection is withdrawn by sender");
		}
		connection.status = "accepted";
		await saveDecision(connection);
		return {
			connection: toConnectionStatusDTO(connection),
		};
	},
);

export const updateConnectionRequestRejected = transactional(
	async (receiverId, connectionPublicId) => {
		const connection = await connectionModel.findOne({
			publicId: connectionPublicId,
		});
		if (!connection) {
			throw new ApiError(404, "Connection request not found");
		}
		if (!connection.receiver.equals(receiverId)) {
			throw new ApiError(
				403,
				"You are not authorized to reject this connection request.",
			);
		}
		if (connection.status === "accepted") {
			throw new ApiError(
				409,
				"Connection already accepted. Try to delete the connection",
			);
		}
		if (connection.status === "rejected") {
			throw new ApiError(409, "Connection already rejected");
		}
		if (connection.status === "cancelled") {
			throw new ApiError(409, "Connection is withdrawn by sender");
		}
		connection.status = "rejected";
		await saveDecision(connection);
		return {
			connection: toConnectionStatusDTO(connection),
		};
	},
);

export const updateConnectionRequestCancelled = transactional(
	async (senderId, connectionPublicId) => {
		const connection = await connectionModel.findOne({
			publicId: connectionPublicId,
		});
		if (!connection) {
			throw new ApiError(404, "Connection request not found");
		}
		if (!connection.sender.equals(senderId)) {
			throw new ApiError(
				403,
				"You are not authorized to cancel this connection request.",
			);
		}
		if (connection.status === "accepted") {
			throw new ApiError(
				409,
				"Connection already accepted. Try to delete the connection",
			);
		}
		if (connection.status === "rejected") {
			throw new ApiError(409, "Connection already rejected");
		}
		if (connection.status === "cancelled") {
			throw new ApiError(409, "Connection already cancelled");
		}
		connection.status = "cancelled";
		await saveDecision(connection);
		return {
			connection: toConnectionStatusDTO(connection),
		};
	},
);

export const listIncomingConnectionRequests = (userId, params = {}) =>
	relationshipPage(
		connectionModel
			.find({
				receiver: userId,
				status: "pending",
			})
			.populate(connectionUserPopulate),
		params,
		"requests",
		toConnectionDTO,
	);

export const listOutgoingConnectionRequests = (userId, params = {}) =>
	relationshipPage(
		connectionModel
			.find({
				sender: userId,
				status: "pending",
			})
			.populate(connectionUserPopulate),
		params,
		"requests",
		toConnectionDTO,
	);

export const listConnections = (userId, params = {}) =>
	relationshipPage(
		connectionModel
			.find({
				$or: [{ sender: userId }, { receiver: userId }],
				status: "accepted",
			})
			.populate(connectionUserPopulate),
		params,
		"connections",
		toConnectionDTO,
	);

export const deleteConnection = transactional(async (userId, connectionPublicId) => {
	const connection = await connectionModel.findOne({
		publicId: connectionPublicId,
	});
	if (!connection) {
		throw new ApiError(404, "Connection not found");
	}
	if (!(connection.receiver.equals(userId) || connection.sender.equals(userId))) {
		throw new ApiError(403, "You are not authorized to delete this connection request.");
	}
	await connection.deleteOne();
	await removeAlerts({ connectionPublicId });
	return null;
});
