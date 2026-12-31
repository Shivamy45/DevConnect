import { notify, removeAlerts } from "./notification.service.js";
import { matchingContext, searchPage, projectMatch } from "./matching.service.js";
import { checkCapacity, resolveOpenings } from "./openings.service.js";
import { lockAccounts } from "./accountLock.js";
import Message from "../models/message.model.js";
import Request from "../models/collaborationRequest.model.js";
import { transactional } from "../db/transaction.js";
import { cancelClosedRequests } from "./requestLifecycle.js";
import projectModel from "../models/project.model.js";
import userModel from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";
import { nanoid } from "nanoid";
import { resolveSkills } from "./skill.service.js";
import { toProjectDTO, toProjectSearchDTO } from "../dtos/project.dto.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const getTeamSize = (project) => project.members.length + 1;

export const projectPopulateOptions = [
	{ path: "openings.skills.skill", ordered: true, select: "publicId name category icon" },
	{
		path: "owner",
		ordered: true,
		select: "publicId username name profilePic developerType",
	},
	{
		path: "requiredSkills",
		ordered: true,
		select: "publicId name category icon",
	},
	{
		path: "members.userId",
		ordered: true,
		select: "publicId username name profilePic developerType",
	},
];

const isProjectMember = (project, userId) =>
	project.members.some((member) => member.userId?._id.equals(userId));

const populateProject = (project) => project.populate(projectPopulateOptions);

export const recalculateProjectStatus = (project) => {
	if (project.status === "COMPLETED") {
		return;
	}

	const teamSize = getTeamSize(project);
	if (teamSize >= project.maxMembers) {
		project.status = "IN_PROGRESS";
	} else {
		project.status = "OPEN";
	}
};

export const createProject = transactional(async (userId, input) => {
	await lockAccounts(userId);
	const projectDetails = {
		...input,
		openings: await resolveOpenings(input.openings ?? []),
	};
	if (projectDetails.requiredSkills?.length) {
		const resolvedSkills = await resolveSkills(projectDetails.requiredSkills);
		const uniqueRequiredSkills = [
			...new Map(resolvedSkills.map((id) => [id.toString(), id])).values(),
		];

		projectDetails.requiredSkills = uniqueRequiredSkills;
	}
	const project = new projectModel({
		...projectDetails,
		publicId: "PRJ_" + nanoid(12),
		owner: userId,
		status: projectDetails.maxMembers === 1 ? "IN_PROGRESS" : "OPEN",
	});
	checkCapacity(project);
	await project.save();
	await populateProject(project);
	return { project: toProjectDTO(project) };
});

export const getProjectByPublicId = async (projectId, userId) => {
	const project = await projectModel
		.findOne({ publicId: projectId })
		.populate(projectPopulateOptions);
	if (!project) {
		throw new ApiError(404, "Project not found");
	}
	if (project.visibility !== "PUBLIC") {
		if (!userId) throw new ApiError(401, "Unauthorized");
		const owner = project.owner?._id.equals(userId);
		const member = project.visibility === "PRIVATE" && isProjectMember(project, userId);
		if (!owner && !member) throw new ApiError(403, "Project access denied");
	}
	return {
		project: toProjectDTO(project),
	};
};

export const updateProject = transactional(async (userId, changes, projectPublicId) => {
	const projectDetails = { ...changes };
	if (Object.keys(projectDetails).length === 0) throw new ApiError(400, "No changes found");
	if (projectDetails.requiredSkills?.length) {
		const resolvedSkills = await resolveSkills(projectDetails.requiredSkills);
		projectDetails.requiredSkills = [
			...new Map(resolvedSkills.map((skillId) => [skillId.toString(), skillId])).values(),
		];
	}
	const project = await projectModel.findOne({
		publicId: projectPublicId,
	});
	if (!project) {
		throw new ApiError(404, "Project not found");
	}
	if (!project.owner.equals(userId)) {
		throw new ApiError(403, "You are not authorized for this operation");
	}
	if (project.status === "COMPLETED") {
		if (
			projectDetails.maxMembers !== undefined ||
			projectDetails.openings !== undefined ||
			projectDetails.requiredSkills !== undefined
		) {
			throw new ApiError(400, "Cannot modify recruitment settings of a completed project");
		}
	}
	if (projectDetails.maxMembers !== undefined) {
		const teamSize = getTeamSize(project);
		if (projectDetails.maxMembers < teamSize) {
			throw new ApiError(400, "maxMembers cannot be less than current team size");
		}
	}
	if (projectDetails.openings)
		projectDetails.openings = await resolveOpenings(
			projectDetails.openings,
			project.openings,
		);
	for (const [key, value] of Object.entries(projectDetails)) {
		if (value !== undefined) project[key] = value;
	}
	checkCapacity(project);
	recalculateProjectStatus(project);
	await project.save();
	await cancelClosedRequests(project);
	await populateProject(project);
	return {
		project: toProjectDTO(project),
	};
});

export const leaveProject = transactional(async (userId, projectPublicId) => {
	const project = await projectModel
		.findOne({
			publicId: projectPublicId,
		})
		.select("+board");
	if (!project) {
		throw new ApiError(404, "Project not found");
	}
	if (project.status === "COMPLETED") {
		throw new ApiError(400, "Cannot leave a completed project");
	}
	if (project.owner.equals(userId)) {
		throw new ApiError(400, "Project owner cannot leave the project");
	}
	const memberIndex = project.members.findIndex((member) =>
		member.userId?._id.equals(userId),
	);
	if (memberIndex === -1) {
		throw new ApiError(403, "You are not a member of this project");
	}
	project.unassign((await userModel.findById(userId).select("publicId")).publicId);
	project.members.splice(memberIndex, 1);
	recalculateProjectStatus(project);
	await project.save();
	await removeAlerts({ projectPublicId, recipient: userId });
	await notify(
		"MEMBER_LEFT",
		userId,
		[project.owner, ...project.members.map((m) => m.userId)],
		project,
	);
	await populateProject(project);
	return {
		project: toProjectDTO(project),
	};
});

export const removeProjectMember = transactional(
	async (ownerId, projectPublicId, username) => {
		const project = await projectModel
			.findOne({
				publicId: projectPublicId,
			})
			.select("+board");
		if (!project) {
			throw new ApiError(404, "Project not found");
		}
		if (!project.owner.equals(ownerId)) {
			throw new ApiError(403, "You are not authorized for this operation");
		}
		if (project.status === "COMPLETED") {
			throw new ApiError(400, "Cannot remove members from a completed project");
		}
		const user = await userModel.findOne({ username });
		if (!user) {
			throw new ApiError(404, "User not found");
		}
		if (project.owner.equals(user._id)) {
			throw new ApiError(400, "Project owner cannot be removed");
		}
		const memberIndex = project.members.findIndex((member) => member.userId.equals(user._id));
		if (memberIndex === -1) {
			throw new ApiError(404, "User is not a member of this project");
		}
		project.unassign(user.publicId);
		project.members.splice(memberIndex, 1);
		recalculateProjectStatus(project);
		await project.save();
		await removeAlerts({ projectPublicId, recipient: user._id });
		await notify("MEMBER_REMOVED", ownerId, [user._id], project);
		await populateProject(project);
		return {
			project: toProjectDTO(project),
		};
	},
);

export const updateProjectStatus = transactional(async (ownerId, projectPublicId, status) => {
	const project = await projectModel.findOne({
		publicId: projectPublicId,
	});
	if (!project) {
		throw new ApiError(404, "Project not found");
	}
	if (!project.owner.equals(ownerId)) {
		throw new ApiError(403, "You are not authorized for this operation");
	}
	if (status !== "COMPLETED") {
		throw new ApiError(400, "Only project completion is supported");
	}
	if (project.status !== "IN_PROGRESS") {
		throw new ApiError(400, "Project must be in progress before it can be completed");
	}
	project.status = "COMPLETED";
	await notify(
		"PROJECT_COMPLETED",
		ownerId,
		project.members.map((m) => m.userId),
		project,
	);
	await project.save();
	await cancelClosedRequests(project);
	await populateProject(project);
	return {
		project: toProjectDTO(project),
	};
});

export const deleteProject = transactional(async (userId, projectPublicId) => {
	const project = await projectModel.findOne({
		publicId: projectPublicId,
	});
	if (!project) {
		throw new ApiError(404, "Project not found");
	}
	if (!project.owner.equals(userId)) {
		throw new ApiError(403, "You are not authorized for this operation");
	}
	await project.deleteOne();
	await Request.deleteMany({ projectId: project._id });
	await Message.deleteMany({ project: project._id });
	await removeAlerts({ projectPublicId });
	return null;
});

export const projectDiscoveryQuery = (filter, order) =>
	projectModel
		.find(filter)
		.select(
			"publicId title description owner visibility requiredSkills openings members.userId members.openingId externalLinks coverImage status maxMembers createdAt updatedAt -_id",
		)
		.populate({
			path: "owner",
			select: "publicId username name profilePic developerType -_id",
		})
		.populate({
			path: "requiredSkills",
			select: "publicId name category icon -_id",
		})
		.populate({
			path: "openings.skills.skill",
			select: "publicId name category icon -_id",
		})
		.sort({ ...order, _id: 1 })
		.collation({ locale: "en", strength: 2 })
		.lean();

export const listProjectsBySearch = async (
	{ q, requiredSkills, status, sort, page, limit },
	viewer,
) => {
	const context = await matchingContext(viewer, "project", sort);
	const filter = {
		visibility: "PUBLIC",
	};

	if (q) {
		filter.title = {
			$regex: escapeRegex(q),
			$options: "i",
		};
	}

	if (status) {
		filter.status = status;
	}

	if (requiredSkills?.length) {
		const resolvedSkills = await resolveSkills(requiredSkills.map(({ skill }) => skill));
		const uniqueRequiredSkills = [
			...new Map(resolvedSkills.map((skillId) => [skillId.toString(), skillId])).values(),
		];

		filter.$and = uniqueRequiredSkills.map((skill) => ({
			$or: [{ requiredSkills: skill }, { "openings.skills.skill": skill }],
		}));
	}

	const sortOptions = {
		best_match: { title: 1 },
		newest: { createdAt: -1 },
		oldest: { createdAt: 1 },
	};

	const query = projectDiscoveryQuery(filter, sortOptions[sort]);
	const { items, ...meta } = await searchPage({
		query,
		filter,
		page,
		limit,
		context,
		match: projectMatch,
		toDTO: toProjectSearchDTO,
	});
	return { projects: items, ...meta };
};

export async function listMyProjects(userId, { role, status, page, limit }) {
	const owned = { owner: userId },
		joined = { "members.userId": userId };
	const filter =
		role === "owned" ? owned : role === "joined" ? joined : { $or: [owned, joined] };
	if (status) filter.status = status;
	const [projects, total] = await Promise.all([
		projectModel
			.find(filter)
			.sort({ updatedAt: -1, _id: -1 })
			.skip((page - 1) * limit)
			.limit(limit)
			.populate(projectPopulateOptions),
		projectModel.countDocuments(filter),
	]);
	return {
		projects: projects.map((project) => ({
			...toProjectDTO(project),
			role: project.owner._id.equals(userId) ? "owned" : "joined",
		})),
		pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
	};
}
