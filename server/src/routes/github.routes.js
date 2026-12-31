import express from "express";
import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import Project from "../models/project.model.js";
import User from "../models/user.model.js";
import auth from "../middlewares/auth.middleware.js";
import { limiter } from "../middlewares/http.middleware.js";
import ApiError from "../utils/ApiError.js";
import { transactional } from "../db/transaction.js";
import { lockAccounts } from "../services/accountLock.js";
import { publicIdValueSchema } from "../validations/common.validation.js";
import {
	configured,
	begin,
	exchange,
	random,
	listRepos,
	snapshot,
	publicRead,
} from "../services/github.js";

const router = express.Router();
const limit = limiter(20);
const send = (res, data = {}) => res.json({ success: true, data });
const demo = (req) =>
	req.app.locals.localDemo &&
	process.env.NODE_ENV === "development" &&
	req.app.locals.githubDemo;
const provider = (req) => demo(req)?.read || publicRead;
const account = async (user) => {
	const row = await User.findById(user).select("githubId githubLogin");
	return row?.githubId ? { id: row.githubId, login: row.githubLogin } : null;
};
const ids = (p) => [p.owner, ...p.members.map((m) => m.userId)];
const changed = (req, p) => req.app.get("workChanged")?.(ids(p));
async function linkUser(user, profile) {
	try {
		const result = await User.updateOne(
			{ _id: user, githubId: { $exists: false } },
			{ $set: { githubId: profile.id, githubLogin: profile.login } },
		);
		if (!result.matchedCount)
			throw new ApiError(409, "Disconnect your current GitHub account first.");
	} catch (e) {
		if (e.code === 11000)
			throw new ApiError(409, "That GitHub account is already connected.");
		throw e;
	}
}
const disconnect = transactional(async (user) => {
	await User.updateOne(
		{ _id: user },
		{ $unset: { githubId: 1, githubLogin: 1, githubPending: 1 } },
	);
	const projects = await Project.find({
		owner: user,
		"repository.id": { $exists: true },
	}).select("owner members.userId");
	await Project.updateMany(
		{ owner: user, "repository.id": { $exists: true } },
		{ $unset: { repository: 1 } },
		{ timestamps: false },
	);
	return projects;
});
router.get("/public/:id", async (req, res) => {
	const p = await Project.findOne({
		publicId: projectId.parse(req.params.id),
		visibility: "PUBLIC",
	})
		.select("repository.fullName")
		.lean();
	send(res, { fullName: p?.repository?.fullName || null, demo: !!demo(req) });
});
router.use(auth);
router.get("/", async (req, res) => {
	const profile = await account(req.user._id);
	const count = await Project.countDocuments({
		owner: req.user._id,
		"repository.id": { $exists: true },
	});
	send(res, { profile, count, enabled: configured() || !!demo(req), demo: !!demo(req) });
});
router.post("/connect", limit, async (req, res) => {
	if (demo(req)) {
		await linkUser(req.user._id, demo(req).profile(req.user));
		return send(res, { connected: true });
	}
	send(res, { url: await begin(req.user._id, req.sessionId) });
});
router.post("/callback", limit, async (req, res) => {
	if (demo(req)) throw new ApiError(400, "Unavailable in the local demo.");
	await linkUser(req.user._id, await exchange(req.user._id, req.sessionId, req.body));
	send(res);
});
router.delete("/", async (req, res) => {
	for (const project of await disconnect(req.user._id)) changed(req, project);
	send(res);
});
router.get("/repositories", limit, async (req, res) => {
	const profile = await account(req.user._id);
	if (!profile) throw new ApiError(409, "Connect GitHub first.");
	send(
		res,
		await listRepos(
			provider(req),
			profile,
			z.coerce
				.number()
				.int()
				.min(1)
				.max(1000)
				.parse(req.query.page ?? 1),
		),
	);
});
const projectId = publicIdValueSchema("PRJ_", "project");
async function load(req, res, next) {
	const p = await Project.findOne({ publicId: projectId.parse(req.params.id) })
		.select("owner members.userId publicId +repository")
		.lean();
	const owner = p?.owner.equals(req.user._id);
	if (
		!p ||
		(!owner && (req.method !== "GET" || !ids(p).some((id) => id.equals(req.user._id))))
	)
		throw new ApiError(403, "Project owner access required.");
	res.locals.project = p;
	res.locals.owner = owner;
	next();
}
router.get("/projects/:id", load, async (req, res) => {
	const { project, owner } = res.locals;
	const r = project.repository;
	const repository = r
		? {
				id: r.id,
				fullName: r.fullName,
				branch: r.branch,
				language: r.language,
				events: r.events,
				syncedAt: r.syncedAt,
				hookAt: r.hookAt,
				hookEnabled: !!r.secret,
			}
		: null;
	send(res, {
		owner,
		repository,
		demo: !!demo(req),
		connected: owner && !!(await account(req.user._id)),
	});
});
const attach = transactional(async (user, p, data) => {
	await lockAccounts(user);
	const profile = await account(user);
	if (profile?.id !== data.ownerId) throw new ApiError(409, "GitHub account changed.");
	const result = await Project.updateOne(
		{ _id: p._id, owner: user, repository: { $exists: false } },
		{ $set: { repository: { ...data, link: random() } } },
	);
	if (!result.matchedCount)
		throw new ApiError(409, "Reload this project before linking another repository.");
});
router.post("/projects/:id", limit, load, async (req, res) => {
	const profile = await account(req.user._id);
	if (!profile) throw new ApiError(409, "Connect GitHub first.");
	const id = z.number().int().positive().parse(req.body?.id);
	const data = await snapshot(provider(req), id, profile.id);
	await attach(req.user._id, res.locals.project, data);
	changed(req, res.locals.project);
	send(res);
});
function linked(p) {
	if (!p.repository) throw new ApiError(404, "No linked repository.");
	return { _id: p._id, "repository.link": p.repository.link };
}
router.delete("/projects/:id", load, async (req, res) => {
	const p = res.locals.project;
	await Project.updateOne(linked(p), { $unset: { repository: 1 } });
	changed(req, p);
	send(res);
});
async function sync(req, p, signature) {
	const r = p.repository;
	const filter = linked(p);
	if (signature) {
		filter["repository.secret"] = r.secret;
		filter["repository.receipts"] = { $ne: signature };
	}
	let data;
	try {
		data = await snapshot(provider(req), r.id, r.ownerId);
	} catch (error) {
		if ([403, 404].includes(error.statusCode)) {
			await Project.updateOne(filter, { $unset: { repository: 1 } });
			changed(req, p);
		}
		throw error;
	}
	const update = {
		$set: Object.fromEntries(
			Object.entries(data).map(([key, value]) => ["repository." + key, value]),
		),
	};
	if (signature) {
		update.$set["repository.hookAt"] = new Date();
		update.$push = { "repository.receipts": { $each: [signature], $slice: -64 } };
	}
	// Do not overwrite a more recent refresh or a replacement link.
	const result = await Project.updateOne(
		{ ...filter, "repository.syncedAt": r.syncedAt },
		update,
	);
	if (result.matchedCount) changed(req, p);
	else if (
		!signature ||
		!(await Project.exists({ ...linked(p), "repository.receipts": signature }))
	)
		throw new ApiError(409, "Repository changed. Retry the sync.");
}
router.post("/projects/:id/sync", limit, load, async (req, res) => {
	await sync(req, res.locals.project);
	send(res);
});
router.post("/projects/:id/hook", limit, load, async (req, res) => {
	const p = res.locals.project;
	const secret = random();
	if (demo(req)) throw new ApiError(400, "Webhooks require a real GitHub repository.");
	if (!process.env.CLIENT_ORIGIN)
		throw new ApiError(503, "Configure the browser origin first.");
	const result = await Project.updateOne(linked(p), {
		$set: { "repository.secret": secret, "repository.receipts": [] },
		$unset: { "repository.hookAt": 1 },
	});
	if (!result.matchedCount) throw new ApiError(409, "Repository changed.");
	send(res, { url: process.env.CLIENT_ORIGIN + "/api/github/hooks/" + p.publicId, secret });
});
export async function webhook(req, res) {
	const p = await Project.findOne({ publicId: projectId.parse(req.params.id) })
		.select("owner members.userId +repository")
		.lean();
	const r = p?.repository;
	const header = req.get("x-hub-signature-256") || "";
	if (!r?.secret || !Buffer.isBuffer(req.body) || !/^sha256=[a-f0-9]{64}$/.test(header))
		throw new ApiError(401, "Invalid signature.");
	const mac = createHmac("sha256", r.secret).update(req.body).digest();
	if (!timingSafeEqual(mac, Buffer.from(header.slice(7), "hex")))
		throw new ApiError(401, "Invalid signature.");
	let body;
	try {
		body = JSON.parse(req.body);
	} catch {
		throw new ApiError(400, "Invalid delivery.");
	}
	if (body?.repository?.id !== r.id) throw new ApiError(400, "Repository mismatch.");
	if (r.receipts?.includes(header)) return res.sendStatus(204);
	const event = req.get("x-github-event");
	if (event === "ping") {
		await Project.updateOne(
			{ ...linked(p), "repository.secret": r.secret },
			{ $set: { "repository.hookAt": new Date() } },
			{ timestamps: false },
		);
		changed(req, p);
	} else if (["push", "pull_request", "repository"].includes(event)) {
		// The owner knows the hook secret. Only the upstream API may supply contribution data.
		await sync(req, p, header);
	}
	res.sendStatus(204);
}
export default router;
