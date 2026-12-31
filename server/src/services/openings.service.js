import { nanoid } from "nanoid";
import Skill from "../models/skill.model.js";
import ApiError from "../utils/ApiError.js";

export async function resolveOpenings(input, existing = []) {
	const ids = new Set(existing.map((o) => o.publicId));
	const skills = [...new Set(input.flatMap((o) => o.skills.map((s) => s.skill)))];
	const found = await Skill.find({ publicId: { $in: skills } }).select("publicId");
	const byId = new Map(found.map((s) => [s.publicId, s._id]));
	if (byId.size !== skills.length) throw new ApiError(400, "Unknown opening skill");
	return input.map(({ publicId, title, skills }) => {
		if (publicId && !ids.delete(publicId))
			throw new ApiError(400, "Unknown or duplicate opening");
		if (new Set(skills.map((s) => s.skill)).size !== skills.length)
			throw new ApiError(400, "Duplicate opening skill");
		return {
			publicId: publicId ?? "OPN_" + nanoid(12),
			title,
			skills: skills.map((s) => ({ ...s, skill: byId.get(s.skill) })),
		};
	});
}

export function freeGeneralSeats(project) {
	return (
		project.maxMembers -
		1 -
		project.openings.length -
		project.members.filter((m) => !m.openingId).length
	);
}

export function checkCapacity(project) {
	if (freeGeneralSeats(project) < 0)
		throw new ApiError(400, "Openings exceed available team capacity");
	const ids = new Set(project.openings.map((o) => o.publicId));
	if (project.members.some((m) => m.openingId && !ids.has(m.openingId)))
		throw new ApiError(409, "Cannot remove a filled opening");
}

export function checkOpening(project, id) {
	if (!id) {
		if (freeGeneralSeats(project) <= 0)
			throw new ApiError(409, "Select an available opening");
		return;
	}
	if (!project.openings.some((o) => o.publicId === id))
		throw new ApiError(400, "Unknown opening");
	if (project.members.some((m) => m.openingId === id))
		throw new ApiError(409, "Opening already filled");
}
