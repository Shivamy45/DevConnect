import Connection from "../models/connection.model.js";
import { relationshipPage, relationshipOptions } from "./relationshipPage.js";
import { notify, resolveAlerts, removeAlerts } from "./notification.service.js";
import { lockAccounts } from "./accountLock.js";
import { checkOpening } from "./openings.service.js";
import { transactional } from "../db/transaction.js";
import { cancelClosedRequests } from "./requestLifecycle.js";
import collaborationRequestModel from "../models/collaborationRequest.model.js";
import projectModel from "../models/project.model.js";
import userModel from "../models/user.model.js";
import { recalculateProjectStatus } from "./project.service.js";
import { toCollaborationRequestDTO } from "../dtos/collaboration-request.dto.js";
import ApiError from "../utils/ApiError.js";
import { nanoid } from "nanoid";

const requestPopulateOptions = [
	{
		path: "projectId",
		ordered: true,
		select:
			"publicId title description status maxMembers owner openings.publicId openings.title -_id",
		populate: {
			path: "owner",
			ordered: true,
			select: "publicId username name profilePic developerType -_id",
		},
	},
	{
		path: "senderId",
		ordered: true,
		select: "publicId username name profilePic developerType -_id",
	},
	{
		path: "receiverId",
		ordered: true,
		select: "publicId username name profilePic developerType -_id",
	},
];

const lockProjectForRequest = async (projectPublicId) => {
	const project = await projectModel.findOneAndUpdate(
		{ publicId: projectPublicId },
		{ $inc: { __v: 1 } },
		{ returnDocument: "after", timestamps: false },
	);
	if (!project) {
		throw new ApiError(404, "Project not found");
	}
	return project;
};

const isProjectMember = (project, userId) =>
	project.members.some((member) => member.userId.equals(userId));

const isProjectFull = (project) => 1 + project.members.length >= project.maxMembers;

const assertProjectOpen = (project) => {
	if (project.status !== "OPEN") {
		throw new ApiError(400, "Project is not open for collaboration");
	}
};

const assertProjectNotFull = (project) => {
	if (isProjectFull(project)) {
		throw new ApiError(409, "Project is full");
	}
};

const findPendingProjectRequestForUser = (projectId, userId) =>
	collaborationRequestModel.findOne({
		projectId,
		status: "PENDING",
		$or: [{ senderId: userId }, { receiverId: userId }],
	});

const populateRequest = (request) => request.populate(requestPopulateOptions);

export const createCollaborationApplication = transactional(
	async (applicantId, { projectPublicId, message, openingId }) => {
		const project = await lockProjectForRequest(projectPublicId);

		assertProjectOpen(project);
		assertProjectNotFull(project);

		await lockAccounts(applicantId);
		checkOpening(project, openingId);
		if (project.owner.equals(applicantId)) {
			throw new ApiError(400, "Project owner cannot apply to their own project");
		}

		if (isProjectMember(project, applicantId)) {
			throw new ApiError(409, "You are already a member of this project");
		}

		const existingPending = await findPendingProjectRequestForUser(project._id, applicantId);
		if (existingPending) {
			throw new ApiError(
				409,
				"A pending collaboration request already exists for this project",
			);
		}

		const request = await collaborationRequestModel.create({
			publicId: "CRQ_" + nanoid(12),
			projectId: project._id,
			senderId: applicantId,
			receiverId: project.owner,
			type: "APPLICATION",
			openingId,
			message,
		});
		await notify("APPLICATION_RECEIVED", applicantId, [project.owner], project, {
			requestPublicId: request.publicId,
		});

		await populateRequest(request);

		return {
			collaborationRequest: toCollaborationRequestDTO(request),
		};
	},
);

export const createCollaborationInvitation = transactional(
	async (ownerId, { projectPublicId, username, message, openingId }) => {
		const project = await lockProjectForRequest(projectPublicId);

		if (!project.owner.equals(ownerId)) {
			throw new ApiError(
				403,
				"You are not authorized to invite collaborators to this project",
			);
		}

		assertProjectOpen(project);
		assertProjectNotFull(project);

		const invitedUser = await userModel.findOne({ username });
		if (!invitedUser) {
			throw new ApiError(404, "User not found");
		}

		await lockAccounts(invitedUser._id);
		checkOpening(project, openingId);
		if (ownerId.equals(invitedUser._id)) {
			throw new ApiError(400, "Project owner cannot invite themselves");
		}

		if (isProjectMember(project, invitedUser._id)) {
			throw new ApiError(409, "User is already a member of this project");
		}

		const existingPending = await findPendingProjectRequestForUser(
			project._id,
			invitedUser._id,
		);
		if (existingPending) {
			throw new ApiError(
				409,
				"A pending collaboration request already exists for this user and project",
			);
		}

		const request = await collaborationRequestModel.create({
			publicId: "CRQ_" + nanoid(12),
			projectId: project._id,
			senderId: ownerId,
			receiverId: invitedUser._id,
			type: "INVITATION",
			openingId,
			message,
		});
		await notify("INVITATION_RECEIVED", ownerId, [invitedUser._id], project, {
			requestPublicId: request.publicId,
		});

		await populateRequest(request);

		return {
			collaborationRequest: toCollaborationRequestDTO(request),
		};
	},
);

export const updateCollaborationRequestAccepted = transactional(
	async (userId, requestPublicId) => {
		const request = await collaborationRequestModel.findOne({
			publicId: requestPublicId,
		});
		if (!request) {
			throw new ApiError(404, "Collaboration request not found");
		}

		if (!request.receiverId.equals(userId)) {
			throw new ApiError(403, "You are not authorized to accept this collaboration request");
		}

		if (request.status !== "PENDING") {
			throw new ApiError(
				409,
				`Collaboration request is already ${request.status.toLowerCase()}`,
			);
		}

		const project = await projectModel.findById(request.projectId);
		if (!project) {
			throw new ApiError(404, "Project not found");
		}

		assertProjectOpen(project);
		assertProjectNotFull(project);

		const memberUserId =
			request.type === "APPLICATION" ? request.senderId : request.receiverId;

		if (project.owner.equals(memberUserId)) {
			throw new ApiError(400, "Project owner cannot be added as a member");
		}

		if (isProjectMember(project, memberUserId)) {
			throw new ApiError(409, "User is already a member of this project");
		}

		checkOpening(project, request.openingId);
		project.members.push({ userId: memberUserId, openingId: request.openingId });
		recalculateProjectStatus(project);
		await project.save();

		request.status = "ACCEPTED";
		await request.save();
		await cancelClosedRequests(project);
		await resolveAlerts({ recipient: userId, requestPublicId });
		await notify(request.type + "_ACCEPTED", userId, [request.senderId], project, {
			requestPublicId,
		});
		await notify(
			"MEMBER_JOINED",
			memberUserId,
			project.members.map((m) => m.userId),
			project,
		);
		await populateRequest(request);

		return {
			collaborationRequest: toCollaborationRequestDTO(request),
		};
	},
);

export const updateCollaborationRequestRejected = transactional(
	async (userId, requestPublicId) => {
		const request = await collaborationRequestModel.findOne({
			publicId: requestPublicId,
		});
		if (!request) {
			throw new ApiError(404, "Collaboration request not found");
		}

		if (!request.receiverId.equals(userId)) {
			throw new ApiError(403, "You are not authorized to reject this collaboration request");
		}

		if (request.status !== "PENDING") {
			throw new ApiError(
				409,
				`Collaboration request is already ${request.status.toLowerCase()}`,
			);
		}

		request.status = "REJECTED";
		const project = await projectModel.findById(request.projectId);
		await resolveAlerts({ recipient: userId, requestPublicId });
		await notify(request.type + "_REJECTED", userId, [request.senderId], project, {
			requestPublicId,
		});
		await request.save();
		await populateRequest(request);

		return {
			collaborationRequest: toCollaborationRequestDTO(request),
		};
	},
);

export const updateCollaborationRequestCancelled = transactional(
	async (userId, requestPublicId) => {
		const request = await collaborationRequestModel.findOne({
			publicId: requestPublicId,
		});
		if (!request) {
			throw new ApiError(404, "Collaboration request not found");
		}

		if (request.status !== "PENDING") {
			throw new ApiError(
				409,
				`Collaboration request is already ${request.status.toLowerCase()}`,
			);
		}

		if (request.type === "APPLICATION") {
			if (!request.senderId.equals(userId)) {
				throw new ApiError(
					403,
					"You are not authorized to cancel this collaboration request",
				);
			}
		} else if (!request.senderId.equals(userId)) {
			throw new ApiError(403, "You are not authorized to cancel this collaboration request");
		}

		request.status = "CANCELLED";
		await removeAlerts({ requestPublicId });
		await request.save();
		await populateRequest(request);

		return {
			collaborationRequest: toCollaborationRequestDTO(request),
		};
	},
);

export const listOutgoingCollaborationApplications = (userId, params = {}) =>
	relationshipPage(
		collaborationRequestModel
			.find({
				senderId: userId,
				type: "APPLICATION",
			})

			.populate(requestPopulateOptions),
		params,
		"collaborationRequests",
		toCollaborationRequestDTO,
	);

export const listIncomingCollaborationApplications = (userId, params = {}) =>
	relationshipPage(
		collaborationRequestModel
			.find({
				receiverId: userId,
				type: "APPLICATION",
			})

			.populate(requestPopulateOptions),
		params,
		"collaborationRequests",
		toCollaborationRequestDTO,
	);

export const listIncomingCollaborationInvitations = (userId, params = {}) =>
	relationshipPage(
		collaborationRequestModel
			.find({
				receiverId: userId,
				type: "INVITATION",
			})

			.populate(requestPopulateOptions),
		params,
		"collaborationRequests",
		toCollaborationRequestDTO,
	);

export const listOutgoingCollaborationInvitations = (userId, params = {}) =>
	relationshipPage(
		collaborationRequestModel
			.find({
				senderId: userId,
				type: "INVITATION",
			})

			.populate(requestPopulateOptions),
		params,
		"collaborationRequests",
		toCollaborationRequestDTO,
	);

// Match the six profile filters, then paginate once across both collections.
export async function listAllRequests(userId, params) {
	const { page, limit } = relationshipOptions.parse(params);
	const sort = { createdAt: -1, _id: -1 };
	const take = page * limit + 1;
	const rows = await collaborationRequestModel.aggregate([
		{ $match: { $or: [{ senderId: userId }, { receiverId: userId }] } },
		{ $sort: sort },
		{ $limit: take },
		{
			$unionWith: {
				coll: Connection.collection.name,
				pipeline: [
					{ $match: { status: "pending", $or: [{ sender: userId }, { receiver: userId }] } },
					{ $sort: sort },
					{ $limit: take },
					{ $set: { type: "CONNECTION", senderId: "$sender", receiverId: "$receiver" } },
				],
			},
		},
		{ $sort: sort },
		{ $skip: (page - 1) * limit },
		{ $limit: limit + 1 },
	]);
	const visible = rows.slice(0, limit);
	await collaborationRequestModel.populate(visible, requestPopulateOptions);
	return {
		requests: visible.map(toCollaborationRequestDTO),
		pagination: { page, limit, hasMore: rows.length > limit },
	};
}
