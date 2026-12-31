import { api, online } from "./api";
import { entries } from "./sampleEntries.js";
export const users = entries.map(([, , stack, name, username, , bio], i) => ({
	sample: true,
	name,
	username,
	publicId: "demo-user-" + i,
	bio,
	skills: stack.split(",").map((name) => ({ skill: { name }, level: "INTERMEDIATE" })),
}));
export const projects = entries.map(([title, description, stack], i) => ({
	sample: true,
	title,
	description,
	owner: users[i],
	publicId: "demo-" + i,
	requiredSkills: stack.split(",").map((name) => ({ name })),
	status: i === 5 ? "IN_PROGRESS" : "OPEN",
	openings: [{ title: entries[i][5], filled: i === 5 }],
	maxMembers: 4,
	members: [],
	createdAt: new Date(
		Date.now() - [2, 4, 6, 10, 16, 22, 30, 52, 80][i] * 3600000,
	).toISOString(),
}));

let pending,
	expires = 0;
export function clearPreview() {
	expires = 0;
}
export function preview() {
	if (Date.now() >= expires) {
		expires = Date.now() + 30000;
		pending = check();
	}
	return pending;
}
async function check() {
	const data = {};
	if (!(await online())) return { projects, users };
	await Promise.all(
		Object.entries({ projects, users }).map(async ([type, list]) => {
			const result = await api("/" + type + "/search", "POST", { limit: 1 }).catch((e) =>
				e.status && e.status < 500 ? {} : null,
			);
			if (!result || result[type]?.length === 0) data[type] = list;
		}),
	);
	return data;
}
