import { Router } from "express";
import { z } from "zod";
import { nanoid } from "nanoid";
import Project from "../models/project.model.js";
import User from "../models/user.model.js";
import auth from "../middlewares/auth.middleware.js";
import { toUserSummaryDTO } from "../dtos/user.dto.js";
import ApiError from "../utils/ApiError.js";
import { publicIdValueSchema } from "../validations/common.validation.js";

const router = Router();
const team = (id) => ({ $or: [{ owner: id }, { "members.userId": id }] });
const date = z.union([z.iso.date(), z.literal("")]).default("");
const common = { title: z.string().trim().min(1).max(120), due: date };
const fields = {
	tasks: z.strictObject({
		...common,
		description: z.string().trim().max(2000).default(""),
		status: z.enum(["todo", "doing", "done"]).default("todo"),
		priority: z.enum(["Low", "Medium", "High"]).default("Medium"),
		assignee: z.string().max(50).default(""),
		milestone: z.string().max(50).default(""),
	}),
	milestones: z.strictObject(common),
};
const revision = z.number().int().nonnegative();
const send = (res, data) =>
	res.set("Cache-Control", "private, no-store").json({ success: true, data });
const empty = () => ({ tasks: [], milestones: [], revision: 0 });
const summary = (p) => ({ publicId: p.publicId, title: p.title, status: p.status });
router.get("/portfolio/:id", async (req, res) => {
	const person = await User.findOne({
		publicId: publicIdValueSchema("USR_", "user").parse(req.params.id),
	}).select("_id +githubId +githubLogin");
	if (!person) throw new ApiError(404, "Developer unavailable");
	const projects = await Project.find({ ...team(person._id), visibility: "PUBLIC" })
		.sort({ updatedAt: -1 })
		.select(
			"publicId title status description createdAt owner members.userId members.joinedAt board.tasks.completedAt board.tasks.assignee repository.fullName repository.id repository.events",
		)
		.lean();
	const dates = [];
	const contributions = new Map();
	const rows = projects.map((p) => {
		const owner = p.owner.equals(person._id);
		const joined = owner
			? p.createdAt
			: p.members.find((m) => m.userId.equals(person._id))?.joinedAt;
		if (joined) dates.push(joined);
		for (const t of p.board?.tasks || [])
			if (t.completedAt && t.assignee === req.params.id) dates.push(t.completedAt);
		const r = p.repository;
		if (person.githubId && r)
			for (const e of r.events || []) {
				if (e.authorId !== person.githubId || (e.type === "pull" && e.state !== "merged"))
					continue;
				const key = e.type === "commit" ? e.key : r.id + "#" + e.key;
				contributions.set(key, { ...e, fullName: r.fullName });
			}
		return {
			...summary(p),
			description: p.description,
			owner,
			joined,
			repository: r?.fullName,
		};
	});
	const activity = [...contributions.values()].sort(
		(a, b) => Date.parse(b.date) - Date.parse(a.date),
	);
	send(res, {
		projects: rows,
		dates,
		github: person.githubId
			? {
					login: person.githubLogin,
					dates: activity.map((e) => e.date),
					commits: activity.filter((e) => e.type === "commit").length,
					merged: activity.filter((e) => e.type === "pull").length,
					activity: activity.slice(0, 12),
					demo: !!req.app.locals.localDemo,
				}
			: null,
	});
});
router.use(auth);
router.get("/", async (req, res) => {
	const projects = await Project.find(team(req.user._id))
		.sort({ updatedAt: -1 })
		.select("publicId title status board")
		.lean();
	send(res, {
		projects: projects.map((p) => {
			const { tasks, milestones } = p.board || empty();
			return {
				...summary(p),
				total: tasks.length,
				done: tasks.filter((t) => t.status === "done").length,
				tasks: tasks
					.filter((t) => t.assignee === req.user.publicId)
					.map(({ id, title, due, status, priority }) => ({
						id,
						title,
						due,
						status,
						priority,
					})),
				milestones: milestones.map((m) => {
					const linked = tasks.filter((t) => t.milestone === m.id);
					return {
						...m,
						total: linked.length,
						done: linked.filter((t) => t.status === "done").length,
					};
				}),
			};
		}),
	});
});
async function load(req, res, next) {
	const project = await Project.findOne({
		...team(req.user._id),
		publicId: publicIdValueSchema("PRJ_", "project").parse(req.params.id),
	})
		.select("__v owner members.userId title publicId status board")
		.lean();
	if (!project) throw new ApiError(403, "Project membership required");
	const ids = [project.owner, ...project.members.map((m) => m.userId)];
	const members = await User.find({ _id: { $in: ids } }).select(
		"name username publicId profilePic",
	);
	res.locals = {
		project,
		ids,
		board: project.board || empty(),
		people: members.map(toUserSummaryDTO),
		owner: project.owner.equals(req.user._id),
	};
	next();
}
function respond(req, res) {
	const { project, board, people, owner } = res.locals;
	send(res, { ...summary(project), ...board, people, owner });
}
router.get("/:id", load, respond);
async function change(req, res, next) {
	const { project, ids, board, people, owner } = res.locals;
	if (project.status === "COMPLETED")
		throw new ApiError(409, "Completed projects are read-only");
	const kind = z.enum(["tasks", "milestones"]).parse(req.params.kind);
	const remove = req.method === "DELETE";
	const create = req.method === "POST";
	if (!owner && (kind === "milestones" || remove))
		throw new ApiError(403, "Only the project owner can do that");
	const input = z
		.strictObject(remove ? { revision } : { revision, value: fields[kind] })
		.parse(req.body);
	const conflict = () =>
		new ApiError(409, "The board changed. Reopen this item to see the latest version.");
	if (input.revision !== board.revision) throw conflict();
	const rows = board[kind];
	const index = rows.findIndex((r) => r.id === req.params.key);
	if (!create && index < 0) throw new ApiError(404, "Item unavailable");
	if (remove) {
		rows.splice(index, 1);
		if (kind === "milestones")
			for (const t of board.tasks) if (t.milestone === req.params.key) t.milestone = "";
	} else {
		if (create && rows.length >= (kind === "tasks" ? 500 : 100))
			throw new ApiError(400, "Board limit reached");
		const row = { ...input.value, id: create ? nanoid(12) : req.params.key };
		if (kind === "tasks") {
			if (row.assignee && !people.some((p) => p.publicId === row.assignee))
				throw new ApiError(400, "Choose a current member");
			if (row.milestone && !board.milestones.some((m) => m.id === row.milestone))
				throw new ApiError(400, "Choose an existing milestone");
			if (row.status === "done") row.completedAt = rows[index]?.completedAt || new Date();
		}
		if (create) rows.push(row);
		else rows[index] = row;
	}
	board.revision++;
	// A simultaneous change to the roster, status or board invalidates this snapshot.
	const updated = await Project.updateOne(
		{ _id: project._id, __v: project.__v, status: project.status },
		{ $set: { board }, $inc: { __v: 1 } },
	);
	if (!updated.matchedCount) throw conflict();
	req.app.get("workChanged")?.(ids);
	next();
}
router.post("/:id/:kind", load, change, respond);
router.patch("/:id/:kind/:key", load, change, respond);
router.delete("/:id/:kind/:key", load, change, respond);
export default router;
