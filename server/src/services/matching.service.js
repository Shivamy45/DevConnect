import ApiError from "../utils/ApiError.js";
import User from "../models/user.model.js";
import { freeGeneralSeats } from "./openings.service.js";

const rank = { BEGINNER: 1, INTERMEDIATE: 2, ADVANCED: 3 };
const percent = (value) => Math.round(100 * value);

function skillMap(entries = []) {
	const result = new Map();
	for (const item of entries) {
		const id = item.skill?.publicId;
		if (!id || !rank[item.level]) continue;
		if (rank[item.level] > (rank[result.get(id)?.level] ?? 0)) result.set(id, item);
	}
	return result;
}

function profile(user) {
	const known = skillMap(user.skills);
	const goals = skillMap(user.wantToLearn);
	for (const [id, goal] of goals) {
		if (rank[known.get(id)?.level] >= rank[goal.level]) goals.delete(id);
	}
	return { id: user._id, publicId: user.publicId, known, goals };
}

export async function loadProfile(viewer) {
	if (!viewer) return null;
	const user = await User.findById(viewer._id)
		.select("publicId skills wantToLearn")
		.populate({ path: "skills.skill wantToLearn.skill", select: "publicId name" })
		.lean();
	return user ? profile(user) : null;
}

export async function matchingContext(viewer, mode, sort) {
	const context = modeContext(await loadProfile(viewer), mode);
	return { ...context, rankByScore: sort === "best_match" };
}

export function modeContext(person, mode) {
	const fallback = (reason) => ({ matching: { mode, personalized: false, reason } });
	if (!person) return fallback("SIGN_IN_REQUIRED");
	if (!person.known.size) return fallback("ADD_SKILLS");
	if (["mentorship", "exchange"].includes(mode) && !person.goals.size)
		return fallback("ADD_LEARNING_GOALS");
	return { person, matching: { mode, personalized: true, reason: null } };
}

function coverage(known, requirements, current = new Map()) {
	let earned = 0,
		possible = 0;
	const skills = [];
	for (const [id, requirement] of requirements) {
		const { skill, level, weight = 1 } = requirement;
		const actual = known.get(id)?.level ?? null;
		const baseline = rank[current.get(id)?.level] ?? 0;
		const contribution = Math.max(
			0,
			Math.min(1, ((rank[actual] ?? 0) - baseline) / (rank[level] - baseline)),
		);
		earned += weight * contribution;
		possible += weight;
		skills.push({
			publicId: id,
			name: skill.name,
			startingLevel: current.get(id)?.level ?? null,
			target: level,
			actual,
			weight,
			score: percent(contribution),
		});
	}
	return { score: possible ? percent(earned / possible) : null, skills };
}

export function projectMatch(person, project) {
	if (
		project.status !== "OPEN" ||
		project.owner?.publicId === person.publicId ||
		project.members.some((m) => String(m.userId) === String(person.id))
	)
		return null;
	const common = skillMap(
		project.requiredSkills.map((skill) => ({ skill, level: "BEGINNER" })),
	);
	const filled = new Set(project.members.map((m) => m.openingId));
	const choices = [];
	for (const opening of project.openings) {
		if (filled.has(opening.publicId)) continue;
		const requirements = new Map([...common, ...skillMap(opening.skills)]);
		if (requirements.size)
			choices.push({
				openingId: opening.publicId,
				title: opening.title,
				...coverage(person.known, requirements),
			});
	}
	if (common.size && freeGeneralSeats(project) > 0)
		choices.push({ openingId: null, title: null, ...coverage(person.known, common) });
	if (!choices.length) return null;
	choices.sort((a, b) => b.score - a.score);
	return { score: choices[0].score, bestOpeningId: choices[0].openingId, choices };
}

export function developerCoverage(person, user) {
	const other = profile(user);
	if (!other.known.size || person.publicId === other.publicId) return null;
	const shared = coverage(other.known, person.known);
	const learn = coverage(other.known, person.goals, person.known);
	const teach = coverage(person.known, other.goals, other.known);
	return { shared, learn, teach };
}

export function scoreDeveloper(coverage, mode) {
	if (!coverage) return null;
	const { shared, learn, teach } = coverage;
	let score;
	switch (mode) {
		case "mentorship":
			score = learn.score;
			break;
		case "exchange":
			score =
				learn.score && teach.score
					? Math.round((2 * learn.score * teach.score) / (learn.score + teach.score))
					: 0;
			break;
		case "collaboration":
			score =
				learn.score === null
					? shared.score
					: Math.round((shared.score + learn.score) / 2);
			break;
	}
	return { score, shared, learn, teach };
}

export function developerMatch(person, user, mode) {
	return scoreDeveloper(developerCoverage(person, user), mode);
}

function pageResult(items, matching, page, limit, total) {
	return {
		items,
		matching,
		pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
	};
}

// Input order breaks ties. Bucket zero holds unscored search results.
export function rankedPage(matching, page, limit, toDTO) {
	if (page * limit > 1000)
		throw new ApiError(400, "Narrow your search to the first 1000 ranked results");
	const skip = (page - 1) * limit;
	const buckets = Array.from({ length: 102 }, () => []);
	let total = 0,
		lowest = buckets.length;
	return {
		add(row, compatibility) {
			const index = (compatibility?.score ?? -1) + 1;
			total++;
			if (total > skip + limit && index <= lowest) return;
			buckets[index].push({ ...toDTO(row), match: compatibility });
			lowest = Math.min(index, lowest);
			if (total > skip + limit) {
				buckets[lowest].pop();
				while (!buckets[lowest].length) lowest++;
			}
		},
		result() {
			return pageResult(
				buckets.slice().reverse().flat().slice(skip),
				matching,
				page,
				limit,
				total,
			);
		},
	};
}

export async function searchPage({ query, filter, page, limit, context, match, toDTO }) {
	const { person, matching } = context;
	if (!person || !context.rankByScore) {
		// Ordinary sorts keep database ordering and score only the requested page.
		const [rows, total] = await Promise.all([
			query.skip((page - 1) * limit).limit(limit),
			query.model.countDocuments(filter),
		]);
		const items = rows.map((row) =>
			person ? { ...toDTO(row), match: match(person, row, matching.mode) } : toDTO(row),
		);
		return pageResult(items, matching, page, limit, total);
	}
	const ranking = rankedPage(matching, page, limit, toDTO);
	for await (const row of query.cursor({ batchSize: 100 })) {
		ranking.add(row, match(person, row, matching.mode));
	}
	return ranking.result();
}
