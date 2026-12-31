import Connection from "../models/connection.model.js";
import Request from "../models/collaborationRequest.model.js";
import { toUserSearchDTO } from "../dtos/user.dto.js";
import { toProjectSearchDTO } from "../dtos/project.dto.js";
import { userDiscoveryQuery } from "./user.service.js";
import { projectDiscoveryQuery } from "./project.service.js";
import {
	loadProfile,
	modeContext,
	projectMatch,
	developerCoverage,
	scoreDeveloper,
	rankedPage,
} from "./matching.service.js";

const skillIds = (map) => Array.from(map.values(), (entry) => entry.skill._id);

async function projectsFor(person, { page, limit }) {
	const { matching } = modeContext(person, "project");
	const ranking = rankedPage(matching, page, limit, toProjectSearchDTO);
	if (!matching.personalized) return ranking.result();

	const pending = await Request.distinct("projectId", {
		status: "PENDING",
		$or: [
			{ type: "APPLICATION", senderId: person.id },
			{ type: "INVITATION", receiverId: person.id },
		],
	});
	const skills = skillIds(person.known);
	const query = projectDiscoveryQuery(
		{
			visibility: "PUBLIC",
			status: "OPEN",
			owner: { $ne: person.id },
			"members.userId": { $ne: person.id },
			_id: { $nin: pending },
			$or: [
				{ requiredSkills: { $in: skills } },
				{ "openings.skills.skill": { $in: skills } },
			],
		},
		{ title: 1 },
	);
	for await (const project of query.cursor({ batchSize: 100 })) {
		const match = projectMatch(person, project);
		if (match?.score > 0) ranking.add(project, match);
	}
	return ranking.result();
}

async function developersFor(person, modes, { page, limit }) {
	const rankings = {};
	const active = [];
	for (const mode of modes) {
		const { matching } = modeContext(person, mode);
		rankings[mode] = rankedPage(matching, page, limit, toUserSearchDTO);
		if (matching.personalized) active.push(mode);
	}
	if (active.length) {
		const links = await Connection.find({
			status: { $in: ["pending", "accepted", "rejected"] },
			$or: [{ sender: person.id }, { receiver: person.id }],
		})
			.select("sender receiver")
			.lean();
		const excluded = links.map((link) =>
			link.sender.equals(person.id) ? link.receiver : link.sender,
		);
		const skills = skillIds(person.goals);
		if (active.includes("collaboration")) skills.push(...skillIds(person.known));
		const query = userDiscoveryQuery(
			{ _id: { $nin: [person.id, ...excluded] }, "skills.skill": { $in: skills } },
			{ username: 1 },
		);
		for await (const user of query.cursor({ batchSize: 100 })) {
			const coverage = developerCoverage(person, user);
			for (const mode of active) {
				const match = scoreDeveloper(coverage, mode);
				if (match?.score > 0) rankings[mode].add(user, match);
			}
		}
	}
	return Object.fromEntries(modes.map((mode) => [mode, rankings[mode].result()]));
}

export async function recommendProjects(viewer, options) {
	return projectsFor(await loadProfile(viewer), options);
}
export async function recommendDevelopers(viewer, options) {
	const sections = await developersFor(
		await loadProfile(viewer),
		[options.mode],
		options,
	);
	return sections[options.mode];
}
export async function recommendOverview(viewer, { limit }) {
	const person = await loadProfile(viewer);
	const options = { page: 1, limit };
	const [projects, developers] = await Promise.all([
		projectsFor(person, options),
		developersFor(person, ["collaboration", "mentorship", "exchange"], options),
	]);
	return { projects, developers };
}
