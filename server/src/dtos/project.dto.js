import { toSkillDTO } from "./skill.dto.js";
import { toUserSummaryDTO } from "./user.dto.js";

const toOpenings = (project) =>
	(project.openings ?? []).map((o) => ({
		publicId: o.publicId,
		title: o.title,
		filled: project.members?.some((m) => m.openingId === o.publicId) ?? false,
		skills: o.skills.map((s) => ({
			skill: toSkillDTO(s.skill),
			level: s.level,
			weight: s.weight,
		})),
	}));

export const toProjectDTO = (project) => {
	if (!project?.publicId) return null;

	return {
		publicId: project.publicId,
		title: project.title,
		description: project.description,
		owner: toUserSummaryDTO(project.owner),
		visibility: project.visibility,
		openings: toOpenings(project),
		requiredSkills: toRequiredSkillsDTO(project.requiredSkills),
		externalLinks: toExternalLinksDTO(project.externalLinks),
		coverImage: toCoverImageDTO(project.coverImage),
		status: project.status,
		maxMembers: project.maxMembers,
		members: toProjectMembersDTO(project.members),
		createdAt: project.createdAt,
		updatedAt: project.updatedAt,
	};
};

export const toProjectSearchDTO = (project) => {
	if (!project?.publicId) return null;

	return {
		publicId: project.publicId,
		title: project.title,
		description: project.description,
		owner: toUserSummaryDTO(project.owner),
		visibility: project.visibility,
		openings: toOpenings(project),
		requiredSkills: toRequiredSkillsDTO(project.requiredSkills),
		externalLinks: toExternalLinksDTO(project.externalLinks),
		coverImage: toCoverImageDTO(project.coverImage),
		status: project.status,
		maxMembers: project.maxMembers,
		createdAt: project.createdAt,
		updatedAt: project.updatedAt,
	};
};

export const toProjectSummaryDTO = (project) => {
	if (!project?.publicId) return null;

	return {
		publicId: project.publicId,
		title: project.title,
		description: project.description,
		status: project.status,
		maxMembers: project.maxMembers,
		owner: toUserSummaryDTO(project.owner),
	};
};

const toRequiredSkillsDTO = (skills) => {
	if (!Array.isArray(skills)) return [];

	return skills.map(toSkillDTO).filter(Boolean);
};

const toProjectMembersDTO = (members) => {
	if (!Array.isArray(members)) return [];

	return members
		.map((member) => {
			const user = toUserSummaryDTO(member.userId ?? member.user);
			if (!user) return null;

			return {
				publicId: user.publicId,
				username: user.username,
				name: user.name,
				profilePic: user.profilePic,
				developerType: user.developerType,
				openingId: member.openingId ?? null,
				joinedAt: member.joinedAt ?? null,
			};
		})
		.filter(Boolean);
};

const toExternalLinksDTO = (links) => {
	if (!Array.isArray(links)) return [];

	return links.map((link) => ({
		name: link.name,
		url: link.url,
	}));
};

const toCoverImageDTO = (coverImage) => {
	if (!coverImage) return null;

	return {
		publicId: coverImage.publicId ?? null,
		url: coverImage.url ?? null,
	};
};
