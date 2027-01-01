import "../scripts/integration-env.js";
import nodemailer from "nodemailer";
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";
import { once } from "node:events";
import mongoose from "mongoose";
import { startReplica } from "../scripts/replica.js";
import { createChatServer } from "../src/realtime.js";
import { io as connectSocket } from "socket.io-client";
import cloudinary from "../src/config/cloudinary.js";
import Project from "../src/models/project.model.js";
import Request from "../src/models/collaborationRequest.model.js";
import User from "../src/models/user.model.js";
import Connection from "../src/models/connection.model.js";

import { apiLimit } from "../src/middlewares/http.middleware.js";
import sharp from "sharp";

beforeEach(() => apiLimit.resetKey("127.0.0.1"));

let directory, replica, server, io, owner, alice, bob;
const password = "Sample123!";
const requests = "collaboration-requests/";
async function api(method, path, cookie = "", body) {
	const response = await fetch("http://127.0.0.1:" + server.address().port + "/api/" + path, {
		method,
		headers: { cookie, "content-type": "application/json" },
		body: JSON.stringify(body),
	});
	const result = await response.json();
	const headers = response.headers.getSetCookie();
	const cookies = headers.map((h) => h.split(";")[0]).join("; ");
	return { ...result, status: response.status, headers, cookies };
}

async function register(name) {
	const email = name + "@example.com";
	const r = await api("POST", "auth/register", "", { email, password, name });
	assert.equal(r.status, 201, r.message);
	return { ...r.data.user, cookies: r.cookies };
}

before(async () => {
	process.env.ACCESS_SECRET_KEY = "local-test-access";
	process.env.REFRESH_SECRET_KEY = "local-test-refresh";
	const probe = createServer().listen(0, "127.0.0.1");
	await once(probe, "listening");
	const { port } = probe.address();
	probe.close();
	directory = await mkdtemp(join(tmpdir(), "devconnect-"));
	replica = await startReplica(directory, port);
	await mongoose.connect(replica.uri);
	await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
	cloudinary.uploader.upload = async (url, options) => {
		assert.match(url, /^data:image\/svg\+xml;base64,/);
		return { public_id: options.public_id, secure_url: "https://example.com/avatar" };
	};
	cloudinary.uploader.upload_stream = () => assert.fail("Expected a data URL");
	({ server, io } = createChatServer());
	server.listen(0, "127.0.0.1");
	await once(server, "listening");
	owner = await register("Owner");
	alice = await register("Alice");
	bob = await register("Bobby");
});

after(async () => {
	if (io) await io.close();
	await mongoose.disconnect();
	await replica?.stop();
	if (directory) await rm(directory, { recursive: true });
});

async function project(options = {}) {
	const r = await api("POST", "projects", owner.cookies, {
		title: "Demo project",
		...options,
	});
	assert.equal(r.status, 201, r.message);
	return r.data.project.publicId;
}
test("rotation is single-use, both cookies renew, logout revokes only this session", async () => {
	const login = await api("POST", "auth/login", "", { email: owner.email, password });
	assert.equal(login.status, 200, login.stack);
	const refresh = (cookie) => api("POST", "auth/refreshToken", cookie);
	const attempts = await Promise.all([refresh(login.cookies), refresh(login.cookies)]);
	assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 401]);
	const next = attempts.find((r) => r.status === 200);
	assert.equal(next.headers.length, 2);
	for (const h of next.headers) assert.match(h, /HttpOnly.*SameSite=Strict/i);
	assert.match(next.headers[0], /Max-Age=900;/);
	assert.match(next.headers[1], /Max-Age=2592000;/);
	const rotated = await refresh(next.cookies);
	assert.equal(rotated.status, 200);
	const logout = await api("POST", "auth/logout", rotated.cookies);
	assert.equal(logout.status, 200);
	assert.equal(logout.headers.length, 2);
	assert.ok(logout.headers.every((h) => h.includes("1970")));
	assert.equal((await refresh(rotated.cookies)).status, 401);
	assert.equal((await User.findOne({ email: owner.email })).refreshTokens.length, 1);
});

test("autocomplete, profile proficiency and multi-skill project search", async () => {
	const requiredSkills = [];
	for (const name of ["react", "node"]) {
		const r = await api("POST", "skills", owner.cookies, { name });
		requiredSkills.push(r.data.skill.publicId);
	}
	const r = await api("GET", "skills/search?q=%20Reac%20");
	assert.equal(r.data.skills[0].name, "react");
	assert.equal((await api("GET", "skills/search?q=")).status, 400);
	const skills = [{ skill: requiredSkills[0], level: "ANY" }];
	assert.equal((await api("PATCH", "users/me", alice.cookies, { skills })).status, 400);
	assert.equal((await api("POST", "users/search", "", { skills })).status, 200);
	const id = await project({ requiredSkills });
	await project({ requiredSkills: requiredSkills.slice(0, 1) });
	const result = await api("POST", "projects/search", "", {
		requiredSkills: requiredSkills.map((skill) => ({ skill })),
	});
	assert.equal(result.status, 200, result.stack);
	assert.deepEqual(
		result.data.projects.map((p) => p.publicId),
		[id],
	);
});

test("opposite connection requests share a single relationship", async () => {
	const send = (from, to) => api("POST", "connections/request/" + to.publicId, from.cookies);
	const results = await Promise.all([send(alice, bob), send(bob, alice)]);
	assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
	assert.equal(await Connection.countDocuments(), 1);
});

test("project access distinguishes guests, owners, private members and outsiders", async () => {
	const get = (id, user) => api("GET", "projects/" + id, user?.cookies);
	assert.equal((await get(await project())).status, 200);
	for (const visibility of ["PRIVATE", "UNLISTED"]) {
		const id = await project({ visibility });
		assert.equal((await get(id)).status, 401);
		assert.equal((await get(id, owner)).status, 200);
		assert.equal((await get(id, bob)).status, 403);
		if (visibility === "PRIVATE") {
			await Project.updateOne(
				{ publicId: id },
				{
					$push: {
						members: { userId: (await User.findOne({ email: alice.email }))._id },
					},
				},
			);
			assert.equal((await get(id, alice)).status, 200);
		}
	}
});

const apply = (id, user) =>
	api("POST", requests + "apply", user.cookies, { projectPublicId: id });
const invite = (id, user) =>
	api("POST", requests + "invite", owner.cookies, {
		projectPublicId: id,
		username: user.username,
	});
const accept = (r, user) =>
	api("PATCH", requests + r.data.collaborationRequest.publicId + "/accept", user.cookies);

test("application and invitation cannot duplicate a pending request, deletion clears it", async () => {
	const id = await project();
	const results = await Promise.all([apply(id, alice), invite(id, alice)]);
	assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
	const p = await Project.findOne({ publicId: id });
	assert.equal(await Request.countDocuments({ projectId: p._id }), 1);
	assert.equal((await api("DELETE", "projects/" + id, bob.cookies)).status, 403);
	assert.equal((await api("DELETE", "projects/" + id, owner.cookies)).status, 200);
	assert.equal(await Request.countDocuments({ projectId: p._id }), 0);
});

test("only one candidate gets the last slot and the other request is cancelled", async () => {
	const id = await project({ maxMembers: 2 });
	const a = await apply(id, alice);
	const b = await invite(id, bob);
	assert.equal(a.status, 201, a.stack);
	assert.equal(b.status, 201, b.stack);
	assert.equal((await accept(b, alice)).status, 403);
	const results = await Promise.all([accept(a, owner), accept(b, bob)]);
	assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
	const p = await Project.findOne({ publicId: id });
	assert.equal(p.members.length, 1);
	assert.equal(p.status, "IN_PROGRESS");
	assert.deepEqual((await Request.find({ projectId: p._id })).map((r) => r.status).sort(), [
		"ACCEPTED",
		"CANCELLED",
	]);
	assert.equal(
		(
			await api("PATCH", "projects/" + id + "/status", owner.cookies, {
				status: "COMPLETED",
			})
		).status,
		200,
	);
});

test("invited members can join and leave, owners can remove members", async () => {
	const id = await project({ maxMembers: 2 });
	for (const leave of [true, false]) {
		const r = await invite(id, bob);
		assert.equal((await accept(r, bob)).status, 200);
		const path = "projects/" + id + "/members/" + (leave ? "me" : bob.username);
		const result = await api("DELETE", path, leave ? bob.cookies : owner.cookies);
		assert.equal(result.status, 200, result.stack);
		assert.equal(result.data.project.status, "OPEN");
		assert.deepEqual(result.data.project.members, []);
	}
});

test("failed request save rolls back project membership", async (t) => {
	const id = await project();
	const invitation = await invite(id, alice);
	t.mock.method(Request.prototype, "save", async () => {
		throw new Error("simulated write failure");
	});
	const result = await accept(invitation, alice);
	assert.equal(result.status, 500);
	assert.equal(result.stack, undefined);
	assert.equal(result.message, "Internal Server Error");
	const p = await Project.findOne({ publicId: id });
	assert.equal(p.members.length, 0);
	assert.equal((await Request.findOne({ projectId: p._id })).status, "PENDING");
});

test("registration cleans up the uploaded avatar if persistence fails", async (t) => {
	const destroy = t.mock.method(cloudinary.uploader, "destroy", async () => {});
	t.mock.method(User.prototype, "save", async () => {
		throw new Error("simulated registration failure");
	});
	const email = "failed@example.com";
	const r = await api("POST", "auth/register", "", { email, password, name: "Failed" });
	assert.equal(r.status, 500);
	assert.equal(destroy.mock.callCount(), 1);
	assert.match(destroy.mock.calls[0].arguments[0], /^ATR_USR_/);
	assert.equal(await User.countDocuments({ email }), 0);
});

test("closing recruitment by reducing capacity cancels pending requests", async () => {
	const id = await project();
	const r = await apply(id, alice);
	assert.equal(r.status, 201);
	const update = await api("PATCH", "projects/" + id, owner.cookies, { maxMembers: 1 });
	assert.equal(update.status, 200, update.stack);
	assert.equal(update.data.project.status, "IN_PROGRESS");
	assert.equal((await accept(r, owner)).status, 409);
	const p = await Project.findOne({ publicId: id });
	assert.equal((await Request.findOne({ projectId: p._id })).status, "CANCELLED");
});

test("concurrent project deletion and invitation leave no orphan", async () => {
	const id = await project();
	const p = await Project.findOne({ publicId: id });
	const [deleted, invited] = await Promise.all([
		api("DELETE", "projects/" + id, owner.cookies),
		invite(id, alice),
	]);
	assert.equal(deleted.status, 200);
	assert.ok([201, 404].includes(invited.status));
	assert.equal(await Request.countDocuments({ projectId: p._id }), 0);
});

test("unique indexes reject duplicate writes even outside the services", async () => {
	const link = await Connection.create({
		publicId: "CON_testbaseline",
		sender: (await User.findOne({ email: owner.email }))._id,
		receiver: (await User.findOne({ email: alice.email }))._id,
	});
	await assert.rejects(
		Connection.create({
			publicId: "CON_abcdefghijkl",
			sender: link.receiver,
			receiver: link.sender,
		}),
		{ code: 11000 },
	);
	const id = await project();
	await apply(id, alice);
	const p = await Project.findOne({ publicId: id });
	const request = await Request.findOne({ projectId: p._id });
	await assert.rejects(
		Request.create({
			publicId: "CRQ_abcdefghijkl",
			projectId: p._id,
			senderId: request.receiverId,
			receiverId: request.senderId,
			type: "INVITATION",
		}),
		{ code: 11000 },
	);
});

const loginAs = (user, pass = password) =>
	api("POST", "auth/login", "", { email: user.email, password: pass });
const newPassword = "Newpass123!";

test("device sessions are private, stable across refresh and immediately revocable", async () => {
	const user = await register("Device");
	const second = await loginAs(user);
	const list = await api("GET", "sessions", user.cookies);
	assert.equal(list.data.sessions.length, 2);
	assert.equal(list.data.sessions.filter((s) => s.current).length, 1);
	assert.ok(!JSON.stringify(list.data).includes("tokenHash"));
	const other = list.data.sessions.find((s) => !s.current).publicId;
	assert.equal((await api("DELETE", "sessions/" + other, bob.cookies)).status, 404);
	const refreshed = await api("POST", "auth/refresh", second.cookies);
	assert.equal(refreshed.status, 200);
	assert.equal((await api("DELETE", "sessions/" + other, user.cookies)).status, 200);
	assert.equal((await api("GET", "auth/me", refreshed.cookies)).status, 401);
	assert.equal((await api("POST", "auth/refresh", refreshed.cookies)).status, 401);
	assert.equal((await api("GET", "auth/me", user.cookies)).status, 200);
	const third = await loginAs(user);
	assert.equal((await api("DELETE", "sessions/current", third.cookies)).status, 200);
	assert.equal((await api("GET", "users/me", third.cookies)).status, 401);
	const fourth = await loginAs(user);
	assert.equal((await api("POST", "auth/logout-all", user.cookies)).status, 200);
	for (const c of [user.cookies, fourth.cookies])
		assert.equal((await api("GET", "users/me", c)).status, 401);
});

test("password changes require the old password and sign out all devices", async () => {
	const user = await register("Password");
	const second = await loginAs(user);
	const change = (currentPassword) =>
		api("PATCH", "auth/password", user.cookies, { currentPassword, newPassword });
	assert.equal((await change("incorrect")).status, 401);
	assert.equal((await change(password)).status, 200);
	assert.equal((await api("GET", "users/me", second.cookies)).status, 401);
	assert.equal((await loginAs(user)).status, 401);
	assert.equal((await loginAs(user, newPassword)).status, 200);
});

test("reset emails use one-time codes, prevent replay and expire", async (t) => {
	const user = await register("Recover");
	const mail = [];
	const capture = nodemailer.createTransport({ jsonTransport: true });
	t.mock.method(nodemailer, "createTransport", () => ({
		sendMail: async (options) => {
			const result = await capture.sendMail(options);
			mail.push(JSON.parse(result.message));
		},
	}));
	const forgot = (email) => api("POST", "auth/forgot-password", "", { email });
	const initial = { SMTP_URL: process.env.SMTP_URL, MAIL_FROM: process.env.MAIL_FROM };
	t.after(() => {
		for (const [k, v] of Object.entries(initial))
			if (v === undefined) delete process.env[k];
			else process.env[k] = v;
	});
	delete process.env.SMTP_URL;
	assert.equal((await forgot(user.email)).status, 503);
	process.env.SMTP_URL = "smtp://localhost";
	process.env.MAIL_FROM = "test@example.com";
	const r = await forgot(user.email);
	assert.equal(r.status, 202, r.stack);
	assert.equal((await forgot("unknown@example.com")).message, r.message);
	await forgot(user.email);
	await t.waitFor(() => mail.length === 1);
	assert.equal(mail.length, 1);
	const token = mail[0].text.split("\n\n")[1];
	assert.equal(mail[0].to[0].address, user.email);
	assert.ok(!JSON.stringify(r).includes(token));
	const reset = (token) => api("POST", "auth/reset-password", "", { token, newPassword });
	const results = await Promise.all([reset(token), reset(token)]);
	assert.deepEqual(results.map((r) => r.status).sort(), [200, 400]);
	assert.equal((await api("GET", "auth/me", user.cookies)).status, 401);
	assert.equal((await loginAs(user, newPassword)).status, 200);
	await forgot(user.email);
	await t.waitFor(() => mail.length === 2);
	await User.updateOne({ email: user.email }, { resetExpiresAt: new Date(0) });
	assert.equal((await reset(mail[1].text.split("\n\n")[1])).status, 400);
});

test("account deletion cascades owned projects and cleans up joined projects and relationships", async (t) => {
	const user = await register("Deleting");
	const destroy = t.mock.method(cloudinary.uploader, "destroy", async () => {});
	const remove = (u, pass = password) =>
		api("DELETE", "users/me", u.cookies, { password: pass });
	const owned = (await api("POST", "projects", user.cookies, { title: "Owned project" })).data
		.project.publicId;
	await api("POST", "conversations/" + owned + "/messages", user.cookies, {
		content: "Private",
	});
	const ownedId = (await Project.findOne({ publicId: owned }))._id;
	await api("POST", requests + "invite", user.cookies, {
		projectPublicId: owned,
		username: alice.username,
	});
	assert.equal((await remove(user, "incorrect")).status, 401);
	const id = await project({ maxMembers: 2 });
	assert.equal((await accept(await invite(id, user), user)).status, 200);
	const link = await api("POST", "connections/request/" + bob.publicId, user.cookies);
	assert.equal(link.status, 200);
	const u = await User.findOne({ email: user.email });
	const response = await remove(user);
	assert.equal(response.status, 200, response.stack);
	assert.equal(destroy.mock.callCount(), 1);
	assert.equal(await User.findById(u._id), null);
	assert.equal(await Project.findById(ownedId), null);
	assert.equal(await mongoose.model("Message").countDocuments({ project: ownedId }), 0);
	assert.equal(await Request.countDocuments({ projectId: ownedId }), 0);
	assert.equal(
		await mongoose.model("Notification").countDocuments({ projectPublicId: owned }),
		0,
	);
	assert.equal(await Request.countDocuments({ candidateId: u._id }), 0);
	assert.equal(await Connection.countDocuments({ sender: u._id }), 0);
	const p = await Project.findOne({ publicId: id });
	assert.equal(p.members.length, 0);
	assert.equal(p.status, "OPEN");
	assert.equal((await api("GET", "users/me", user.cookies)).status, 401);
});

test("my projects separates joined and owned projects and enforces member visibility", async () => {
	const user = await register("Projects");
	const privateId = await project({ visibility: "PRIVATE" });
	await accept(await invite(privateId, user), user);
	const own = await api("POST", "projects", user.cookies, {
		title: "My work",
		visibility: "UNLISTED",
	});
	const get = (q) => api("GET", "users/me/projects" + q, user.cookies);
	assert.equal((await api("GET", "users/me/projects")).status, 401);
	assert.equal((await get("?role=other")).status, 400);
	const page = await get("?limit=1&page=2");
	assert.equal(page.data.pagination.total, 2);
	assert.equal(page.data.projects.length, 1);
	assert.equal(
		(await get("?role=owned")).data.projects[0].publicId,
		own.data.project.publicId,
	);
	assert.equal((await get("?role=joined")).data.projects[0].publicId, privateId);
	const path = "projects/" + privateId + "/members";
	assert.equal((await api("GET", path, bob.cookies)).status, 403);
	assert.equal(
		(await api("GET", path, user.cookies)).data.members[0].publicId,
		user.publicId,
	);
	assert.equal(
		(await api("GET", "users/" + user.publicId)).data.user.username,
		user.username,
	);
});

test("role-specific applications and invitations compete for a reserved opening", async () => {
	const skill = (await api("POST", "skills", owner.cookies, { name: "Kotlin" })).data.skill
		.publicId;
	const openings = [
		{ title: "Android developer", skills: [{ skill, level: "ADVANCED", weight: 3 }] },
	];
	const id = await project({ maxMembers: 3, openings });
	const path = "projects/" + id;
	const get = async () => (await api("GET", path)).data.project;
	const opening = (await get()).openings[0];
	assert.equal(opening.skills[0].skill.publicId, skill);
	const body = { projectPublicId: id, openingId: opening.publicId };
	const a = await api("POST", requests + "apply", alice.cookies, body);
	const b = await api("POST", requests + "invite", owner.cookies, {
		...body,
		username: bob.username,
	});
	assert.equal(a.status, 201, a.stack);
	assert.equal(b.data.collaborationRequest.openingId, body.openingId);
	const results = await Promise.all([accept(a, owner), accept(b, bob)]);
	assert.deepEqual(results.map((r) => r.status).sort(), [200, 409]);
	const p = await get();
	assert.equal(p.status, "OPEN");
	assert.equal(p.openings[0].filled, true);
	assert.equal(p.members[0].openingId, body.openingId);
	assert.equal((await api("PATCH", path, owner.cookies, { openings: [] })).status, 409);
	const search = await api("POST", "projects/search", "", {
		requiredSkills: [{ skill }],
	});
	assert.equal(search.data.projects[0].openings[0].filled, true);
	assert.equal(
		(await api("DELETE", path + "/members/" + p.members[0].username, owner.cookies)).status,
		200,
	);
	assert.equal((await get()).openings[0].filled, false);
	assert.equal((await api("PATCH", path, owner.cookies, { openings: [] })).status, 200);
});

test("opening edits enforce owner access, reserved seats, and pending request cleanup", async () => {
	const openings = [{ title: "Engineer" }];
	const id = await project({ maxMembers: 2 });
	const path = "projects/" + id;
	const change = (user, openings) => api("PATCH", path, user.cookies, { openings });
	assert.equal((await change(bob, openings)).status, 403);
	assert.equal((await change(owner, [...openings, ...openings])).status, 400);
	const general = await apply(id, alice);
	const edited = await change(owner, openings);
	const openingId = edited.data.project.openings[0].publicId;
	assert.equal((await accept(general, owner)).status, 409);
	assert.equal((await apply(id, bob)).status, 409);
	const targeted = await api("POST", requests + "apply", alice.cookies, {
		projectPublicId: id,
		openingId,
	});
	assert.equal(targeted.status, 201, targeted.stack);
	assert.equal((await change(owner, [])).status, 200);
	assert.equal((await accept(targeted, owner)).status, 409);
	assert.equal((await invite(id, bob)).status, 201);
});

test("logout without a refresh cookie revokes the active session and DELETE sessions revokes all", async () => {
	const user = await register("Sessions");
	const other = await loginAs(user);
	await api("POST", "auth/logout", user.cookies.split(";")[0]);
	assert.equal((await api("GET", "auth/me", user.cookies)).status, 401);
	assert.equal((await api("DELETE", "sessions", other.cookies)).status, 200);
	assert.equal((await api("GET", "auth/me", other.cookies)).status, 401);
});

async function matchingSkill(name) {
	const row = await mongoose.model("Skill").create({
		name,
		category: "GENERAL",
		publicId: "SKL_" + (await import("nanoid")).nanoid(12),
	});
	return row.publicId;
}
const rated = (skill, level = "ADVANCED") => ({ skill, level });
async function setProfile(user, skills, wantToLearn = []) {
	const result = await api("PATCH", "users/me", user.cookies, { skills, wantToLearn });
	assert.equal(result.status, 200, result.stack);
}
async function discover(type, user, body) {
	const response = await api("POST", type + "/search", user?.cookies, body);
	assert.equal(response.status, 200, response.stack);
	return response.data;
}

test("project ranking precedes pagination, respects weights and ignores unavailable roles", async () => {
	const user = await register("ProjectMatcher");
	const js = await matchingSkill("matchJS"),
		db = await matchingSkill("matchDB");
	await setProfile(user, [rated(js, "INTERMEDIATE")]);
	const create = async (title, opts) => {
		const result = await api("POST", "projects", owner.cookies, {
			title: "FitDemo " + title,
			...opts,
		});
		assert.equal(result.status, 201, result.stack);
		return result.data.project;
	};
	const low = await create("Alpha", { requiredSkills: [db] });
	const middle = await create("Beta", {
		maxMembers: 3,
		openings: [
			{ title: "Weighted", skills: [{ ...rated(js), weight: 3 }, rated(db)] },
			{ title: "Unavailable", skills: [rated(js, "BEGINNER")] },
		],
	});
	const top = await create("Zulu", { requiredSkills: [js] });
	await create("Hidden", { visibility: "PRIVATE", requiredSkills: [js] });
	await create("Closed", { maxMembers: 1, requiredSkills: [js] });
	const invitation = await api("POST", requests + "invite", owner.cookies, {
		projectPublicId: middle.publicId,
		username: bob.username,
		openingId: middle.openings[1].publicId,
	});
	assert.equal((await accept(invitation, bob)).status, 200);
	const search = (body) => discover("projects", user, { q: "FitDemo", ...body });
	const first = await search({ limit: 1 });
	assert.equal(first.matching.personalized, true);
	assert.equal(first.pagination.total, 4);
	assert.equal(first.projects[0].publicId, top.publicId);
	assert.equal(first.projects[0].match.score, 100);
	const second = await search({ limit: 1, page: 2 });
	const match = second.projects[0].match;
	assert.equal(match.score, 50);
	assert.equal(match.bestOpeningId, middle.openings[0].publicId);
	assert.equal(match.choices.length, 1);
	assert.deepEqual(
		match.choices[0].skills.map((s) => s.actual),
		["INTERMEDIATE", null],
	);
	const all = await search({});
	assert.deepEqual(
		all.projects.map((p) => p.match?.score ?? null),
		[100, 50, 0, null],
	);
	assert.equal(all.projects[2].publicId, low.publicId);
	assert.equal(
		(await search({ status: "OPEN", requiredSkills: [{ skill: db }] })).pagination.total,
		2,
	);
	assert.deepEqual((await search({ page: 9 })).projects, []);
	const ordinary = await search({ sort: "oldest" });
	assert.equal(ordinary.matching.personalized, true);
	assert.equal(ordinary.projects[0].publicId, low.publicId);
	assert.equal(ordinary.projects[0].match.score, 0);
	const newest = await search({ sort: "newest", page: 2, limit: 1 });
	assert.equal(newest.projects[0].publicId, top.publicId);
	assert.equal(newest.projects[0].match.score, 100);
	const guest = await discover("projects", null, { q: "FitDemo", sort: "oldest" });
	assert.equal(guest.matching.reason, "SIGN_IN_REQUIRED");
	assert.equal(guest.projects[0].match, undefined);
	assert.ok(!JSON.stringify(all).includes("userId"));
	await setProfile(bob, [rated(js)]);
	const joined = await discover("projects", bob, { q: "FitDemo Beta" });
	assert.equal(joined.projects[0].match, null);
	await setProfile(owner, [rated(js)]);
	const mine = await discover("projects", owner, { q: "FitDemo" });
	assert.ok(mine.projects.every((p) => p.match === null));
});

test("collaboration, one-way mentorship and mutual exchange give distinct rankings", async () => {
	const viewer = await register("PairViewer"),
		mentor = await register("PairAlpha"),
		peer = await register("PairBeta"),
		swap = await register("PairZulu");
	const js = await matchingSkill("pairJS"),
		rust = await matchingSkill("pairRust");
	const search = (options) => discover("users", viewer, { q: "Pair", ...options });
	const guest = await discover("users", null, { q: "Pair" });
	assert.equal(guest.matching.reason, "SIGN_IN_REQUIRED");
	assert.equal((await search({})).matching.reason, "ADD_SKILLS");
	await setProfile(viewer, [rated(js)]);
	assert.equal((await search({ mode: "exchange" })).matching.reason, "ADD_LEARNING_GOALS");
	await setProfile(viewer, [rated(js), rated(rust, "BEGINNER")], [rated(rust)]);
	await setProfile(mentor, [rated(rust)]);
	await setProfile(peer, [rated(js), rated(rust)]);
	await setProfile(swap, [rated(rust, "INTERMEDIATE")], [rated(js)]);
	const collaboration = await search({});
	assert.equal(collaboration.users[0].publicId, peer.publicId);
	assert.equal(collaboration.users[0].match.score, 100);
	assert.equal(collaboration.pagination.total, 3);
	const mentoring = await search({ mode: "mentorship" });
	assert.deepEqual(
		mentoring.users.map((u) => u.match.score),
		[100, 100, 50],
	);
	assert.equal(mentoring.users[0].publicId, mentor.publicId);
	for (const sort of ["username_asc", "username_desc"]) {
		const alphabetical = await search({ sort, mode: "mentorship" });
		const expected = sort === "username_asc" ? [mentor, peer, swap] : [swap, peer, mentor];
		assert.deepEqual(alphabetical.users.map((u) => u.publicId), expected.map((u) => u.publicId));
		for (const row of alphabetical.users)
			assert.deepEqual(row.match, mentoring.users.find((u) => u.publicId === row.publicId).match);
	}
	const exchange = await search({ mode: "exchange", limit: 1 });
	const winner = exchange.users[0];
	assert.equal(winner.publicId, swap.publicId);
	assert.equal(winner.match.learn.score, 50);
	assert.equal(winner.match.teach.score, 100);
	assert.equal(winner.match.score, 67);
	assert.equal(
		(await search({ mode: "exchange", page: 2, limit: 1 })).users[0].match.score,
		0,
	);
	assert.ok(!JSON.stringify(exchange).includes("email"));
	const filtered = await search({ skills: [rated(rust, "ADVANCED")], mode: "exchange" });
	assert.equal(filtered.pagination.total, 2);
	assert.equal(
		(await api("POST", "users/search", viewer.cookies, { mode: "unknown" })).status,
		400,
	);
});

test("best opening wins across cursor batches, ties stay stable and repeated skills count once", async () => {
	const user = await register("BatchViewer");
	const target = await matchingSkill("batchTarget");
	const extra = await matchingSkill("batchExtra");
	await setProfile(user, [rated(target, "BEGINNER"), rated(target, "INTERMEDIATE")]);
	const { _id: skill } = await mongoose.model("Skill").findOne({ publicId: extra });
	const creator = await User.findOne({ publicId: owner.publicId });
	await Project.insertMany(
		Array.from({ length: 105 }, (_, i) => ({
			publicId: "PRJ_" + String(i).padStart(12, "0"),
			title: "BatchFit A",
			owner: creator._id,
			requiredSkills: [skill],
		})),
	);
	const result = await api("POST", "projects", owner.cookies, {
		title: "BatchFit Z",
		maxMembers: 3,
		requiredSkills: [target],
		openings: [
			{ title: "First", skills: [rated(target), rated(extra)] },
			{ title: "Second", skills: [rated(target, "INTERMEDIATE")] },
		],
	});
	const search = (page) => discover("projects", user, { q: "BatchFit", limit: 2, page });
	const first = await search(1);
	assert.equal(first.pagination.total, 106);
	const best = first.projects[0].match;
	assert.equal(best.bestOpeningId, result.data.project.openings[1].publicId);
	assert.deepEqual(
		best.choices.map((c) => c.score),
		[100, 33],
	);
	assert.equal(best.choices[0].skills.length, 1);
	const second = await search(2);
	assert.deepEqual(
		second.projects.map((p) => p.publicId),
		(await search(2)).projects.map((p) => p.publicId),
	);
	assert.ok(second.projects.every((p) => p.publicId !== first.projects[1].publicId));
});

async function recommendations(user, path = "") {
	const response = await api("GET", "recommendations" + path, user.cookies);
	assert.equal(response.status, 200, response.stack);
	assert.doesNotMatch(
		JSON.stringify(response.data),
		/"(?:_id|password|email|tokenHash|refreshTokens|userId)":/,
	);
	return response.data;
}

test("recommendations require authentication and never substitute ordinary results", async () => {
	const user = await register("Suggestions");
	for (const path of ["", "/projects", "/developers"]) {
		assert.equal((await api("GET", "recommendations" + path)).status, 401);
	}
	for (const path of [
		"?limit=11",
		"/projects?page=0",
		"/developers?mode=bad",
		"/developers?limit=51",
		"/projects?userId=abc",
	]) {
		assert.equal((await api("GET", "recommendations" + path, user.cookies)).status, 400);
	}
	const overview = await recommendations(user);
	for (const section of [overview.projects, ...Object.values(overview.developers)]) {
		assert.equal(section.matching.reason, "ADD_SKILLS");
		assert.deepEqual(section.items, []);
		assert.equal(section.pagination.total, 0);
	}
	await setProfile(user, [rated(await matchingSkill("uniqueNoGoal"))]);
	const updated = await recommendations(user);
	assert.equal(updated.projects.matching.personalized, true);
	assert.equal(updated.developers.collaboration.matching.personalized, true);
	assert.equal(updated.developers.mentorship.matching.reason, "ADD_LEARNING_GOALS");
	assert.equal(updated.developers.exchange.matching.reason, "ADD_LEARNING_GOALS");
	assert.deepEqual(updated.developers.mentorship.items, []);
});

test("recommended projects exclude ineligible projects and pending requests before pagination", async () => {
	const user = await register("OpenRoles");
	const skill = await matchingSkill("projectSuggestion");
	await setProfile(user, [rated(skill, "INTERMEDIATE")]);
	const opts = { requiredSkills: [skill] };
	await project({ ...opts, visibility: "PRIVATE" });
	await project({ ...opts, visibility: "UNLISTED" });
	await project({ ...opts, maxMembers: 1 });
	const own = await api("POST", "projects", user.cookies, {
		title: "Owned suggestion",
		...opts,
	});
	assert.equal(own.status, 201);
	const joined = await project(opts);
	assert.equal((await accept(await invite(joined, user), user)).status, 200);
	const invited = await project(opts);
	assert.equal((await invite(invited, user)).status, 201);
	const applied = await project(opts);
	const application = await apply(applied, user);
	assert.equal(application.status, 201);
	const role = { title: "Engineer", skills: [rated(skill)] };
	const occupied = await project({ openings: [role], maxMembers: 3 });
	const openingId = (await api("GET", "projects/" + occupied)).data.project.openings[0]
		.publicId;
	const invitation = await api("POST", requests + "invite", owner.cookies, {
		projectPublicId: occupied,
		openingId,
		username: bob.username,
	});
	assert.equal((await accept(invitation, bob)).status, 200);
	const partial = await project({ openings: [role] });
	const top = await project(opts);
	const first = await recommendations(user, "/projects?limit=1");
	assert.deepEqual(first.pagination, { page: 1, limit: 1, total: 2, totalPages: 2 });
	assert.equal(first.items[0].publicId, top);
	assert.equal(first.items[0].match.score, 100);
	const second = await recommendations(user, "/projects?page=2&limit=1");
	assert.equal(second.items[0].publicId, partial);
	assert.equal(second.items[0].match.score, 67);
	assert.equal(second.items[0].match.bestOpeningId, second.items[0].openings[0].publicId);
	assert.deepEqual((await recommendations(user, "?limit=1")).projects, first);
	const cancelled = await api(
		"PATCH",
		requests + application.data.collaborationRequest.publicId + "/cancel",
		user.cookies,
	);
	assert.equal(cancelled.status, 200);
	assert.ok(
		(await recommendations(user, "/projects")).items.some((p) => p.publicId === applied),
	);
});

test("recommendations distinguish mentors, collaborators and reciprocal partners and update with connections", async () => {
	const viewer = await register("SuggestionViewer");
	const mentor = await register("SuggestionMentor");
	const peer = await register("SuggestionPeer");
	const partner = await register("SuggestionPartner");
	const a = await matchingSkill("suggestTeach"),
		b = await matchingSkill("suggestLearn");
	await setProfile(viewer, [rated(a)], [rated(b)]);
	await setProfile(mentor, [rated(b)]);
	await setProfile(peer, [rated(a), rated(b)]);
	await setProfile(partner, [rated(b, "INTERMEDIATE")], [rated(a)]);
	const { developers } = await recommendations(viewer, "?limit=1");
	for (const mode of ["collaboration", "mentorship", "exchange"]) {
		const result = await recommendations(viewer, "/developers?mode=" + mode + "&limit=1");
		assert.deepEqual(result, developers[mode]);
	}
	assert.equal(developers.collaboration.items[0].publicId, peer.publicId);
	assert.equal(developers.mentorship.items[0].publicId, mentor.publicId);
	assert.equal(developers.exchange.items[0].publicId, partner.publicId);
	assert.equal(developers.exchange.pagination.total, 1);
	assert.equal(developers.exchange.items[0].match.teach.score, 100);
	assert.equal(developers.exchange.items[0].match.learn.score, 67);
	const connect = async (from, to) => {
		const r = await api("POST", "connections/request/" + to.publicId, from.cookies);
		assert.equal(r.status, 200, r.stack);
		const sender = await User.findOne({ publicId: from.publicId });
		const receiver = await User.findOne({ publicId: to.publicId });
		return (await Connection.findOne({ sender: sender._id, receiver: receiver._id }))
			.publicId;
	};
	const incoming = await connect(peer, viewer);
	const outgoing = await connect(viewer, mentor);
	const cancelled = await connect(partner, viewer);
	assert.deepEqual((await recommendations(viewer, "/developers")).items, []);
	for (const [id, action, user] of [
		[incoming, "accept", viewer],
		[outgoing, "reject", mentor],
		[cancelled, "cancel", partner],
	]) {
		assert.equal(
			(await api("PATCH", "connections/" + id + "/" + action, user.cookies)).status,
			200,
		);
	}
	const after = await recommendations(viewer, "/developers");
	assert.deepEqual(
		after.items.map((u) => u.publicId),
		[partner.publicId],
	);
	assert.equal(
		(await discover("users", viewer, { q: "SuggestionPeer" })).pagination.total,
		1,
	);
	await setProfile(viewer, [rated(a)]);
	assert.deepEqual((await recommendations(viewer, "/developers?mode=exchange")).items, []);
});

const baseUrl = () => "http://127.0.0.1:" + server.address().port;
function liveClient(t, user, origin = baseUrl()) {
	const socket = connectSocket(baseUrl(), {
		transports: ["websocket"],
		forceNew: true,
		reconnection: false,
		extraHeaders: { Cookie: user?.cookies ?? "", Origin: origin },
	});
	t.after(() => socket.disconnect());
	return socket;
}
async function live(t, user) {
	const socket = liveClient(t, user);
	await once(socket, "connect", { signal: AbortSignal.timeout(4000) });
	return socket;
}
const event = (socket, name) =>
	once(socket, name, { signal: AbortSignal.timeout(4000) }).then(([payload]) => payload);
const emit = (socket, name, projectPublicId, body = {}) =>
	socket.timeout(4000).emitWithAck(name, { projectPublicId, ...body });
async function teamProject(user, options = {}) {
	const id = await project(options);
	const result = await accept(await invite(id, user), user);
	assert.equal(result.status, 200, result.stack);
	return id;
}

test("workspace access follows current team membership regardless of public visibility", async (t) => {
	const id = await teamProject(alice, { visibility: "UNLISTED" });
	const path = "projects/" + id + "/workspace";
	assert.equal((await api("GET", path)).status, 401);
	assert.equal((await api("GET", path, bob.cookies)).status, 403);
	const workspace = await api("GET", path, alice.cookies);
	assert.equal(workspace.status, 200, workspace.stack);
	assert.equal(workspace.data.conversation.role, "member");
	assert.equal(workspace.data.project.owner.publicId, owner.publicId);
	const opened = await api("POST", "conversations", owner.cookies, {
		projectPublicId: id,
	});
	assert.equal(opened.data.conversation.publicId, id);
	const list = await api("GET", "conversations?limit=50", alice.cookies);
	assert.ok(list.data.conversations.some((c) => c.publicId === id));
	assert.equal(
		(await api("GET", "conversations/" + id + "/messages", bob.cookies)).status,
		403,
	);
	assert.equal(
		(await api("POST", path + "/messages", bob.cookies, { content: "no" })).status,
		403,
	);
	assert.equal(
		(await api("POST", path + "/messages", alice.cookies, { content: "  " })).status,
		400,
	);
	assert.equal(
		(
			await api("POST", path + "/messages", alice.cookies, {
				links: ["javascript:invalid"],
			})
		).status,
		400,
	);
	assert.equal(
		(
			await api("POST", path + "/messages", alice.cookies, {
				content: "fake",
				sender: owner.publicId,
			})
		).status,
		400,
	);
	const rejected = await Promise.all([
		event(liveClient(t, null), "connect_error"),
		event(liveClient(t, alice, "https://unrelated.example"), "connect_error"),
	]);
	assert.equal(rejected[0].message, "Unauthorized");
	assert.match(rejected[1].message, /websocket error/i);
	const outsider = await live(t, bob);
	assert.equal((await emit(outsider, "workspace:join", id)).status, 403);
	assert.equal((await emit(outsider, "message:send", id, { content: "no" })).status, 403);
});

test("Socket.IO and HTTP share durable ordered messages, read markers, retries and reconnect history", async (t) => {
	const user = await register("Receiver");
	const id = await teamProject(user);
	const path = "conversations/" + id;
	const a = await live(t, owner),
		b = await live(t, user);
	for (const client of [a, b]) {
		const joined = await emit(client, "workspace:join", id);
		assert.equal(joined.success, true, JSON.stringify(joined));
	}
	const incoming = event(b, "message:new");
	const body = {
		content: "  First message  ",
		clientMessageId: "test_1",
		links: ["https://example.com/demo"],
	};
	const sent = await emit(a, "message:send", id, body);
	assert.equal(sent.success, true, JSON.stringify(sent));
	assert.deepEqual(await incoming, sent.data.message);
	assert.equal(sent.data.message.sender.publicId, owner.publicId);
	assert.equal(sent.data.message.content, "First message");
	const retry = await api("POST", path + "/messages", owner.cookies, body);
	assert.equal(retry.data.created, false);
	assert.equal(retry.data.message.publicId, sent.data.message.publicId);
	const reply = event(a, "message:new");
	const r = await api("POST", path + "/messages", user.cookies, { content: "hello" });
	assert.equal(r.status, 201, r.message);
	assert.equal((await reply).sequence, 2);
	const summary = async () => (await api("GET", path, user.cookies)).data.conversation;
	assert.equal((await summary()).unreadCount, 1);
	assert.equal((await emit(b, "message:read", id, { through: 2 })).data.unreadCount, 0);
	assert.equal(
		(await api("PATCH", path + "/read", user.cookies, { through: 1 })).data.conversation
			.readThrough,
		2,
	);
	assert.equal(
		(await api("PATCH", path + "/read", user.cookies, { through: 999 })).status,
		400,
	);
	b.disconnect();
	const writes = await Promise.all(
		["three", "four", "five"].map((content) =>
			api("POST", path + "/messages", owner.cookies, { content }),
		),
	);
	assert.deepEqual(writes.map((w) => w.data.message.sequence).sort(), [3, 4, 5]);
	const reconnected = await live(t, user);
	assert.equal((await emit(reconnected, "workspace:join", id)).data.lastSequence, 5);
	const history = async (query) =>
		(await api("GET", path + "/messages" + query, user.cookies)).data;
	const next = await history("?after=2&limit=2");
	assert.deepEqual(
		next.messages.map((m) => m.sequence),
		[3, 4],
	);
	assert.equal(next.hasMore, true);
	assert.deepEqual(
		(await history("?before=3")).messages.map((m) => m.sequence),
		[1, 2],
	);
	assert.deepEqual(
		(await history("?limit=2")).messages.map((m) => m.sequence),
		[4, 5],
	);
	assert.equal((await summary()).unreadCount, 3);
	const duplicate = await Promise.all(
		[1, 2].map(() =>
			api("POST", path + "/messages", owner.cookies, {
				content: "once",
				clientMessageId: "parallel",
			}),
		),
	);
	assert.deepEqual(duplicate.map((r) => r.status).sort(), [200, 201]);
	assert.equal((await summary()).lastSequence, 6);
});

test("removed, departed and signed-out sockets lose delivery and write access", async (t) => {
	const user = await register("Former");
	const id = await teamProject(user);
	const path = "projects/" + id;
	const socket = await live(t, user);
	const received = [];
	socket.on("message:new", (m) => received.push(m));
	for (const [target, actor] of [
		[user.username, owner],
		["me", user],
	]) {
		assert.ok((await emit(socket, "workspace:join", id)).success);
		const revoked = event(socket, "workspace:revoked");
		const removal = await api("DELETE", path + "/members/" + target, actor.cookies);
		assert.equal(removal.status, 200, removal.stack);
		assert.equal((await revoked).projectPublicId, id);
		assert.equal(
			(await emit(socket, "message:send", id, { content: "blocked" })).status,
			403,
		);
		assert.equal((await api("GET", path + "/workspace", user.cookies)).status, 403);
		assert.equal(
			(
				await api("POST", path + "/workspace/messages", owner.cookies, {
					content: "members only",
				})
			).status,
			201,
		);
		assert.equal((await accept(await invite(id, user), user)).status, 200);
	}
	await emit(socket, "workspace:join", id);
	const disconnected = event(socket, "disconnect");
	await api("POST", "auth/logout", user.cookies);
	await api("POST", path + "/workspace/messages", owner.cookies, {
		content: "after logout",
	});
	await disconnected;
	assert.deepEqual(received, []);
});

test("attachments are private, bounded and removed with their project", async () => {
	const id = await teamProject(alice);
	const path = "/api/projects/" + id + "/workspace/messages";
	const upload = async (name, bytes) => {
		const form = new FormData();
		form.append("attachment", new Blob([bytes]), name);
		return fetch(baseUrl() + path, {
			method: "POST",
			headers: { cookie: owner.cookies },
			body: form,
		});
	};
	assert.equal((await upload("bad.png", "invalid")).status, 400);
	assert.equal((await upload("too-big.txt", "a".repeat(2 * 1024 * 1024 + 1))).status, 413);
	assert.equal((await upload("exact.txt", "a".repeat(2 * 1024 * 1024))).status, 201);
	const r = await upload("notes.txt", "team notes");
	const result = await r.json();
	assert.equal(r.status, 201, result.stack);
	const message = result.data.message;
	assert.deepEqual(message.attachment, { name: "notes.txt", size: 10 });
	const url = baseUrl() + path + "/" + message.publicId + "/attachment";
	const get = (user) => fetch(url, { headers: { cookie: user.cookies } });
	assert.equal((await get(bob)).status, 403);
	const downloaded = await get(alice);
	assert.equal(await downloaded.text(), "team notes");
	assert.match(downloaded.headers.get("content-disposition"), /^attachment/);
	assert.equal((await api("DELETE", "projects/" + id, owner.cookies)).status, 200);
	assert.equal(
		await mongoose.model("Message").countDocuments({ publicId: message.publicId }),
		0,
	);
	assert.equal((await get(alice)).status, 403);
});

test("completed projects keep history and reject new messages", async () => {
	const id = await teamProject(alice, { maxMembers: 2 });
	const path = "conversations/" + id + "/messages";
	assert.equal((await api("POST", path, owner.cookies, { content: "done" })).status, 201);
	await api("PATCH", "projects/" + id + "/status", owner.cookies, {
		status: "COMPLETED",
	});
	assert.equal((await api("GET", path, alice.cookies)).data.messages.length, 1);
	assert.equal((await api("POST", path, alice.cookies, { content: "late" })).status, 409);
});

test("project subscriptions stay separate and unsubscribing keeps team membership", async (t) => {
	const first = await teamProject(alice);
	const second = await teamProject(alice);
	const viewer = await live(t, alice);
	const author = await live(t, owner);
	const received = [];
	viewer.on("message:new", (message) => received.push(message.projectPublicId));
	assert.equal((await emit(viewer, "workspace:join", first)).success, true);
	assert.equal(
		(await emit(author, "message:send", second, { content: "second only" })).success,
		true,
	);
	const incoming = event(viewer, "message:new");
	await emit(author, "message:send", first, { content: "first only" });
	assert.equal((await incoming).projectPublicId, first);
	assert.ok((await emit(viewer, "workspace:leave", first)).success);
	assert.ok((await emit(viewer, "workspace:join", second)).success);
	await emit(author, "message:send", first, { content: "unsubscribed" });
	const next = event(viewer, "message:new");
	await emit(author, "message:send", second, { content: "subscribed" });
	assert.equal((await next).projectPublicId, second);
	assert.deepEqual(received, [first, second]);
	const history = await api("GET", "conversations/" + first + "/messages", alice.cookies);
	assert.equal(history.data.messages.length, 2);
	const revoked = event(viewer, "workspace:revoked");
	await api("DELETE", "projects/" + second, owner.cookies);
	assert.equal((await revoked).projectPublicId, second);
	assert.equal((await emit(viewer, "workspace:join", second)).status, 403);
});

async function inboxFor(user, query = "") {
	const result = await api("GET", "notifications" + query, user.cookies);
	assert.equal(result.status, 200, result.stack);
	assert.doesNotMatch(
		JSON.stringify(result.data),
		/"(?:_id|recipient|email|refreshTokens|tokenHash|password)":/,
	);
	return result.data;
}
const readAll = (user) => api("PATCH", "notifications/read-all", user.cookies);
const notificationCount = async (user) =>
	(await api("GET", "notifications/unread-count", user.cookies)).data.unreadCount;
const sendConnection = (from, to) =>
	api("POST", "connections/request/" + to.publicId, from.cookies);

test("private inbox delivers to two devices and synchronizes read state and counts", async (t) => {
	const sender = await register("AlertSender"),
		recipient = await register("AlertRecipient");
	const other = await loginAs(recipient);
	const one = await live(t, recipient),
		two = await live(t, other),
		outside = await live(t, sender);
	const seen = [];
	outside.on("notification:new", (item) => seen.push(item));
	assert.equal((await api("GET", "notifications")).status, 401);
	assert.equal((await api("GET", "notifications?unread=no", recipient.cookies)).status, 400);
	const incoming = [event(one, "notification:new"), event(two, "notification:new")];
	const initial = event(two, "notifications:updated");
	assert.equal((await sendConnection(sender, recipient)).status, 200);
	const [first, second] = await Promise.all(incoming);
	assert.deepEqual(first, second);
	assert.equal(first.unreadCount, 1);
	assert.equal((await initial).unreadCount, 1);
	const alert = first.notification;
	assert.equal(alert.actor.publicId, sender.publicId);
	assert.equal(alert.type, "CONNECTION_REQUEST");
	assert.equal(alert.requestStatus, "pending");
	assert.deepEqual((await inboxFor(recipient)).notifications, [alert]);
	assert.equal((await sendConnection(sender, recipient)).status, 409);
	assert.equal(await notificationCount(recipient), 1);
	const path = "notifications/" + alert.publicId + "/read";
	assert.equal((await api("PATCH", path, sender.cookies)).status, 404);
	const sync = event(two, "notifications:updated");
	const read = await api("PATCH", path, recipient.cookies);
	assert.equal((await sync).unreadCount, 0);
	assert.equal((await api("PATCH", path, other.cookies)).data.readAt, read.data.readAt);
	assert.deepEqual((await inboxFor(recipient, "?unread=true")).notifications, []);
	assert.deepEqual(seen, []);
	assert.equal((await inboxFor(recipient)).notifications[0].requestStatus, "pending");
	const resolved = event(two, "notifications:updated");
	const accepted = event(outside, "notification:new");
	assert.equal(
		(
			await api(
				"PATCH",
				"connections/" + alert.connectionPublicId + "/accept",
				recipient.cookies,
			)
		).status,
		200,
	);
	assert.equal((await accepted).notification.type, "CONNECTION_ACCEPTED");
	assert.equal((await resolved).unreadCount, 0);
	assert.equal((await inboxFor(recipient)).notifications[0].requestStatus, "accepted");
	assert.equal(await notificationCount(sender), 1);
	assert.equal(await notificationCount(recipient), 0);
});

test("project requests, decisions, membership and completion reach the appropriate people", async () => {
	const a = await register("Applicant"),
		b = await register("Invitee");
	const id = await project({ maxMembers: 3 });
	const types = async (user) =>
		(await inboxFor(user, "?limit=50")).notifications
			.filter((n) => n.project?.publicId === id)
			.map((n) => n.type);
	const application = await apply(id, a);
	assert.ok((await types(owner)).includes("APPLICATION_RECEIVED"));
	assert.equal((await accept(application, owner)).status, 200);
	assert.deepEqual(await types(a), ["APPLICATION_ACCEPTED"]);
	const invitation = await invite(id, b);
	assert.deepEqual(await types(b), ["INVITATION_RECEIVED"]);
	assert.equal((await inboxFor(b)).notifications[0].requestStatus, "pending");
	await accept(invitation, b);
	assert.equal((await inboxFor(b)).notifications[0].requestStatus, "accepted");
	assert.deepEqual(await types(a), ["MEMBER_JOINED", "APPLICATION_ACCEPTED"]);
	assert.ok((await types(owner)).includes("INVITATION_ACCEPTED"));
	assert.equal(await notificationCount(b), 0);
	assert.equal(
		(await api("DELETE", "projects/" + id + "/members/me", b.cookies)).status,
		200,
	);
	assert.ok((await types(a)).includes("MEMBER_LEFT"));
	assert.deepEqual(await types(b), []);
	await accept(await invite(id, b), b);
	await api("PATCH", "projects/" + id + "/status", owner.cookies, {
		status: "COMPLETED",
	});
	for (const u of [a, b]) assert.equal((await types(u))[0], "PROJECT_COMPLETED");
	const page = await inboxFor(a, "?limit=1&page=2");
	assert.equal(page.notifications.length, 1);
	assert.equal(page.pagination.total, 5);
	assert.equal((await readAll(a)).data.modifiedCount, 5);
	assert.equal((await readAll(a)).data.modifiedCount, 0);
	assert.equal(await notificationCount(b), 1);
	await api("DELETE", "projects/" + id, owner.cookies);
	assert.deepEqual(await types(a), []);
	assert.equal(await notificationCount(b), 0);
});

test("chat notifications work outside a room, suppress retries and clear only through the read cursor", async (t) => {
	const member = await register("ChatAlerts");
	const id = await teamProject(member);
	const path = "conversations/" + id;
	const socket = await live(t, member);
	const incoming = event(socket, "notification:new");
	const body = { content: "Confidential project content", clientMessageId: "one" };
	const sent = await api("POST", path + "/messages", owner.cookies, body);
	const { notification } = await incoming;
	assert.equal(notification.type, "MESSAGE");
	assert.equal(notification.messagePublicId, sent.data.message.publicId);
	assert.doesNotMatch(JSON.stringify(notification), /Confidential/);
	await api("POST", path + "/messages", owner.cookies, body);
	assert.equal(await notificationCount(member), 1);
	const client = await live(t, owner);
	assert.equal((await emit(client, "message:send", id, { content: "second" })).success, true);
	assert.equal(await notificationCount(member), 2);
	await emit(socket, "message:read", id, { through: 1 });
	const data = await inboxFor(member, "?type=MESSAGE&unread=true");
	assert.deepEqual(
		data.notifications.map((n) => n.sequence),
		[2],
	);
	await readAll(member);
	assert.equal((await api("GET", path, member.cookies)).data.conversation.unreadCount, 1);
	await api("DELETE", "projects/" + id + "/members/" + member.username, owner.cookies);
	assert.deepEqual(
		(await inboxFor(member)).notifications.map((n) => n.type),
		["MEMBER_REMOVED"],
	);
	await api("POST", path + "/messages", owner.cookies, { content: "after removal" });
	assert.equal(await notificationCount(member), 1);
});

test("revoked sessions receive no live alerts and offline recipients recover the inbox", async (t) => {
	const user = await register("OfflineAlerts");
	const socket = await live(t, user);
	const received = [];
	socket.on("notification:new", (item) => received.push(item));
	const disconnected = event(socket, "disconnect");
	await api("POST", "auth/logout", user.cookies);
	const id = await project();
	const invitation = await invite(id, user);
	await disconnected;
	assert.deepEqual(received, []);
	const fresh = await loginAs(user);
	assert.equal((await inboxFor(fresh)).notifications[0].type, "INVITATION_RECEIVED");
	await api(
		"PATCH",
		requests + invitation.data.collaborationRequest.publicId + "/cancel",
		owner.cookies,
	);
	assert.equal(await notificationCount(fresh), 0);
});

test("failed transactions produce neither durable nor live alerts", async (t) => {
	const user = await register("RollbackAlerts");
	const socket = await live(t, user);
	const received = [];
	socket.on("notification:new", (item) => received.push(item));
	const { transactional } = await import("../src/db/transaction.js");
	const { notify } = await import("../src/services/notification.service.js");
	const recipient = await User.findOne({ email: user.email });
	const actor = await User.findOne({ email: owner.email });
	const abort = transactional(async () => {
		await notify("CONNECTION_REQUEST", actor._id, [recipient._id]);
		throw new Error("abort after notification");
	});
	await assert.rejects(abort(), /abort after notification/);
	assert.equal(await notificationCount(user), 0);
	const actual = event(socket, "notification:new");
	await sendConnection(owner, user);
	await actual;
	assert.equal(received.length, 1);
	assert.equal(await notificationCount(user), 1);
});

test("declines notify the sender and automatic cancellation removes stale invitations", async () => {
	const applicant = await register("NoticeApplicant"),
		candidate = await register("NoticeCandidate");
	const id = await project({ maxMembers: 2 });
	const request = await apply(id, applicant);
	const reject = (r) =>
		api("PATCH", requests + r.data.collaborationRequest.publicId + "/reject", owner.cookies);
	assert.equal((await reject(request)).status, 200);
	assert.equal((await inboxFor(applicant)).notifications[0].type, "APPLICATION_REJECTED");
	const invitation = await invite(id, candidate);
	const decline = await api(
		"PATCH",
		requests + invitation.data.collaborationRequest.publicId + "/reject",
		candidate.cookies,
	);
	assert.equal(decline.status, 200);
	const incoming = await inboxFor(owner, "?type=INVITATION_REJECTED");
	assert.ok(
		incoming.notifications.some(
			(n) => n.requestPublicId === invitation.data.collaborationRequest.publicId,
		),
	);
	const pending = await invite(id, candidate);
	assert.equal(await notificationCount(candidate), 1);
	await accept(await apply(id, applicant), owner);
	assert.equal(await notificationCount(candidate), 0);
	assert.ok(
		!(await inboxFor(candidate)).notifications.some(
			(n) => n.requestPublicId === pending.data.collaborationRequest.publicId,
		),
	);
	await sendConnection(candidate, applicant);
	const connection = (await inboxFor(applicant, "?type=CONNECTION_REQUEST")).notifications[0];
	await api(
		"PATCH",
		"connections/" + connection.connectionPublicId + "/reject",
		applicant.cookies,
	);
	assert.equal((await inboxFor(candidate)).notifications[0].type, "CONNECTION_REJECTED");
});

test("avatars reject invalid bytes and normalize real images before storage", async (t) => {
	const user = await register("AvatarCheck");
	let uploaded;
	t.mock.method(cloudinary.uploader, "upload_stream", (options, finish) => ({
		end(bytes) {
			uploaded = bytes;
			finish(null, {
				secure_url: "https://example.com/avatar.webp",
				public_id: options.public_id,
			});
		},
	}));
	const upload = async (bytes) => {
		const form = new FormData();
		form.append("avatar", new Blob([bytes], { type: "image/png" }), "photo.png");
		return fetch("http://127.0.0.1:" + server.address().port + "/api/users/me/avatar", {
			method: "PATCH",
			headers: { cookie: user.cookies },
			body: form,
		});
	};
	assert.equal((await upload(Buffer.from("fake"))).status, 400);
	assert.equal((await upload(Buffer.alloc(2097153))).status, 413);
	assert.equal(uploaded, undefined);
	const png = await sharp({
		create: { width: 1000, height: 400, channels: 3, background: "white" },
	})
		.png()
		.toBuffer();
	assert.equal((await upload(png)).status, 200);
	const meta = await sharp(uploaded).metadata();
	assert.equal(meta.format, "webp");
	assert.equal(meta.width, 500);
	assert.equal(meta.height, 200);
});

test("connection and collaboration lists paginate with stable ordering and bounded sizes", async () => {
	const user = await register("PageCheck");
	for (const target of [alice, bob]) {
		const r = await api("POST", "connections/request/" + target.publicId, user.cookies);
		assert.equal(r.status, 200);
	}
	const list = (page) =>
		api("GET", "connections/outgoing?limit=1&page=" + page, user.cookies);
	const first = (await list(1)).data,
		second = (await list(2)).data;
	assert.equal(first.requests.length, 1);
	assert.equal(first.pagination.hasMore, true);
	assert.equal(second.pagination.hasMore, false);
	assert.notEqual(first.requests[0].publicId, second.requests[0].publicId);
	assert.equal((await api("GET", "connections?limit=51", user.cookies)).status, 400);
	assert.equal(
		(await api("GET", requests + "applications/outgoing?page=0", user.cookies)).status,
		400,
	);
	const result = await api("GET", requests + "invitations/outgoing?limit=1", owner.cookies);
	assert.equal(result.status, 200);
	assert.equal(result.data.pagination.limit, 1);
	assert.ok(result.data.collaborationRequests.length <= 1);
});

test("a request can be cancelled from the sender profile state after reload", async () => {
	const a = await register("Requestor"),
		b = await register("Recipient");
	const send = () => api("POST", "connections/request/" + b.publicId, a.cookies);
	const link = (await send()).data.connection;
	const status = async () =>
		(await api("GET", "connections/status/" + b.publicId, a.cookies)).data.connection;
	assert.deepEqual(await status(), { ...link, outgoing: true });
	assert.equal(
		(await api("PATCH", "connections/" + link.publicId + "/cancel", b.cookies)).status,
		403,
	);
	assert.equal(
		(await api("PATCH", "connections/" + link.publicId + "/cancel", a.cookies)).status,
		200,
	);
	assert.equal((await status()).status, "cancelled");
	assert.equal((await send()).data.connection.publicId, link.publicId);
});

test("only known skills can be selected or created", async () => {
	const skills = (await api("GET", "skills")).data.skills;
	assert.ok(skills.some((s) => s.name === "react"));
	assert.equal(
		(await api("POST", "skills", owner.cookies, { name: "not-a-real-skill" })).status,
		400,
	);
	assert.equal(
		(
			await api("POST", "projects", owner.cookies, {
				title: "Bad skill",
				requiredSkills: ["SKL_000000000000"],
			})
		).status,
		400,
	);
});

test("direct and group conversations enforce membership, reconnect and cascade account removal", async (t) => {
	t.mock.method(cloudinary.uploader, "destroy", async () => {});
	const a = await register("Chatowner"),
		b = await register("Chatpeer"),
		c = await register("Chatthird");
	const create = (user, contacts, title) =>
		api("POST", "conversations", user.cookies, {
			kind: title ? "group" : "direct",
			participants: contacts.map((p) => p.publicId),
			title,
		});
	assert.equal((await create(a, [b])).status, 403);
	for (const peer of [b, c]) {
		const link = (await api("POST", "connections/request/" + peer.publicId, a.cookies)).data
			.connection;
		assert.equal(
			(await api("PATCH", "connections/" + link.publicId + "/accept", peer.cookies)).status,
			200,
		);
	}
	const both = await Promise.all([create(a, [b]), create(b, [a])]);
	const direct = both[0].data.conversation;
	assert.equal(direct.publicId, both[1].data.conversation.publicId);
	assert.equal(direct.title, b.name);
	assert.equal((await create(a, [b, b], "Duplicates")).status, 400);
	const group = (await create(a, [b, c], "Team test")).data.conversation;
	const path = (id) => "conversations/" + id + "/messages";
	const client = await live(t, b);
	assert.equal((await emit(client, "workspace:join", group.publicId)).success, true);
	const delivered = event(client, "message:new");
	assert.equal(
		(await api("POST", path(group.publicId), c.cookies, { content: "Hello" })).status,
		201,
	);
	assert.equal((await delivered).content, "Hello");
	assert.equal((await api("GET", path(direct.publicId), c.cookies)).status, 403);
	assert.equal(
		(await api("POST", path(direct.publicId), a.cookies, { content: "Private" })).status,
		201,
	);
	const list = await api("GET", "conversations", b.cookies);
	assert.equal(list.data.conversations.length, 2);
	assert.equal(list.data.conversations.find((r) => r.kind === "direct").unreadCount, 1);
	assert.equal((await api("DELETE", "users/me", c.cookies, { password })).status, 200);
	assert.equal((await api("GET", path(group.publicId), b.cookies)).data.messages.length, 0);
	assert.equal((await api("DELETE", "users/me", a.cookies, { password })).status, 200);
	assert.equal((await api("GET", "conversations", b.cookies)).data.conversations.length, 0);
	assert.equal((await api("GET", path(group.publicId), b.cookies)).status, 403);
});

test("workspace tasks, permissions, live updates and public activity", async (t) => {
	const id = await teamProject(alice);
	const path = "work/" + id;
	const post = (kind, value, revision = 0, user = owner) =>
		api("POST", path + "/" + kind, user.cookies, { value, revision });
	assert.equal((await api("GET", path, bob.cookies)).status, 403);
	assert.equal((await post("milestones", { title: "Launch" }, 0, alice)).status, 403);
	const socket = await live(t, alice);
	const signal = once(socket, "work:changed", { signal: AbortSignal.timeout(4000) });
	const first = await post("milestones", { title: "Launch" });
	assert.equal(first.status, 200, first.message);
	await signal;
	const milestone = first.data.milestones[0].id;
	const value = { title: "Secret task title", assignee: alice.publicId, milestone };
	assert.equal((await post("tasks", value)).status, 409);
	assert.equal((await post("tasks", { ...value, assignee: bob.publicId }, 1)).status, 400);
	assert.equal((await post("tasks", { ...value, due: "2027-02-30" }, 1)).status, 400);
	const made = await post("tasks", value, 1, alice);
	assert.equal(made.status, 200, made.message);
	const key = made.data.tasks[0].id;
	const url = path + "/tasks/" + key;
	assert.equal((await api("DELETE", url, alice.cookies, { revision: 2 })).status, 403);
	const save = () =>
		api("PATCH", url, alice.cookies, { value: { ...value, status: "done" }, revision: 2 });
	assert.deepEqual(
		(await Promise.all([save(), save()])).map((r) => r.status).sort(),
		[200, 409],
	);
	const dash = (await api("GET", "work", alice.cookies)).data.projects.find(
		(p) => p.publicId === id,
	);
	assert.equal(dash.tasks[0].status, "done");
	const profile = (await api("GET", "work/portfolio/" + alice.publicId)).data;
	assert.ok(profile.projects.some((p) => p.publicId === id));
	assert.ok(profile.dates.length >= 2);
	assert.ok(!JSON.stringify(profile).includes(value.title));
	assert.equal(
		(await api("DELETE", path + "/milestones/" + milestone, owner.cookies, { revision: 3 }))
			.data.tasks[0].milestone,
		"",
	);
	await api("DELETE", "projects/" + id + "/members/me", alice.cookies);
	assert.equal((await api("GET", path, owner.cookies)).data.tasks[0].assignee, "");
	assert.equal((await api("GET", path, alice.cookies)).status, 403);
});
test("private project activity stays private and completed boards lock", async () => {
	const id = await project({ visibility: "PRIVATE" });
	const portfolio = await api("GET", "work/portfolio/" + owner.publicId);
	assert.ok(!portfolio.data.projects.some((p) => p.publicId === id));
	await Project.updateOne({ publicId: id }, { status: "COMPLETED" });
	assert.equal(
		(
			await api("POST", "work/" + id + "/tasks", owner.cookies, {
				revision: 0,
				value: { title: "Late" },
			})
		).status,
		409,
	);
});

test("GitHub OAuth state, project ownership, signed refresh, attribution and disconnect", async (t) => {
	const { createHash, createHmac } = await import("node:crypto");
	const config = {
		GITHUB_CLIENT_ID: "test-client",
		GITHUB_CLIENT_SECRET: "test-secret",
		CLIENT_ORIGIN: "http://localhost:5173",
	};
	const original = Object.fromEntries(Object.keys(config).map((k) => [k, process.env[k]]));
	Object.assign(process.env, config);
	const real = global.fetch;
	t.after(() => {
		global.fetch = real;
		for (const [k, v] of Object.entries(original))
			if (v === undefined) delete process.env[k];
			else process.env[k] = v;
	});
	const id = await teamProject(alice);
	const path = "github/projects/" + id;
	const account = { login: "fixture", id: 553 };
	const repo = {
		id: 12345,
		owner: account,
		name: "sample",
		private: false,
		default_branch: "main",
		language: "Go",
	};
	let calls = 0,
		challenge;
	global.fetch = async (url, opts) => {
		if (!String(url).startsWith("https://")) return real(url, opts);
		if (url === "https://github.com/login/oauth/access_token") {
			assert.equal(
				createHash("sha256").update(opts.body.get("code_verifier")).digest("base64url"),
				challenge,
			);
			return Response.json({ access_token: "test-only-token" });
		}
		if (url === "https://api.github.com/user") {
			assert.equal(opts.headers.Authorization, "Bearer test-only-token");
			return Response.json(account);
		}
		assert.equal(
			opts.headers.Authorization,
			"Basic " + Buffer.from("test-client:test-secret").toString("base64"),
		);
		if (url.includes("/users/fixture/"))
			return Response.json([repo, { ...repo, private: true }]);
		if (url.endsWith("/repositories/12345")) return Response.json(repo);
		if (url.endsWith("/repositories/999"))
			return Response.json({ ...repo, id: 999, owner: { id: 6 } });
		if (url.includes("/commits?")) {
			calls++;
			return Response.json([
				{
					sha: "a".repeat(40),
					author: account,
					commit: { message: "Change " + calls, author: { date: new Date().toISOString() } },
				},
			]);
		}
		if (url.includes("/pulls?"))
			return Response.json([
				{
					number: 1,
					state: "closed",
					merged_at: new Date().toISOString(),
					title: "Review",
					user: account,
				},
			]);
		throw Error("Unexpected provider request");
	};
	async function start(user) {
		const redirect = new URL((await api("POST", "github/connect", user.cookies)).data.url);
		challenge = redirect.searchParams.get("code_challenge");
		assert.equal(redirect.searchParams.get("code_challenge_method"), "S256");
		return { state: redirect.searchParams.get("state"), code: "ok" };
	}
	const input = await start(owner);
	const callback = (u, v) => api("POST", "github/callback", u.cookies, v);
	assert.equal((await callback(alice, input)).status, 400);
	assert.equal((await callback(owner, input)).status, 200);
	assert.equal((await callback(owner, input)).status, 400);
	assert.equal((await callback(alice, await start(alice))).status, 409);
	assert.equal((await api("GET", "github/repositories", owner.cookies)).data.repos.length, 1);
	const link = (u, n) => api("POST", path, u.cookies, { id: n });
	assert.equal((await link(alice, 12345)).status, 403);
	assert.equal((await link(owner, 999)).status, 403);
	const linked = await link(owner, 12345);
	assert.equal(linked.status, 200, linked.message);
	assert.equal((await api("GET", path, bob.cookies)).status, 403);
	const hook = await api("POST", path + "/hook", owner.cookies);
	const { secret } = hook.data;
	const payload = JSON.stringify({
		repository: { id: 12345 },
		commits: [{ message: "Invented" }],
	});
	const sig = "sha256=" + createHmac("sha256", secret).update(payload).digest("hex");
	const post = (body) =>
		fetch(baseUrl() + "/api/github/hooks/" + id, {
			method: "POST",
			body,
			headers: {
				"content-type": "application/json",
				"x-hub-signature-256": sig,
				"x-github-event": "push",
			},
		});
	assert.equal((await post(payload + " ")).status, 401);
	assert.equal((await post(payload)).status, 204);
	assert.equal((await post(payload)).status, 204);
	assert.equal(calls, 2);
	const member = await api("GET", path, alice.cookies);
	assert.equal(member.data.repository.events.length, 2);
	assert.ok(!JSON.stringify(member).includes(secret));
	const portfolio = () => api("GET", "work/portfolio/" + owner.publicId);
	const pub = await portfolio();
	assert.equal(pub.data.github.commits, 1);
	assert.equal(pub.data.github.merged, 1);
	assert.ok(!JSON.stringify(pub).includes(secret));
	assert.ok(!JSON.stringify(pub).includes("Invented"));
	const publicLink = () => api("GET", "github/public/" + id);
	assert.equal((await publicLink()).data.fullName, "fixture/sample");
	await Project.updateOne({ publicId: id }, { visibility: "PRIVATE" });
	assert.equal((await publicLink()).data.fullName, null);
	assert.equal((await portfolio()).data.github.commits, 0);
	assert.equal((await api("POST", path + "/sync", alice.cookies)).status, 403);
	assert.equal((await api("DELETE", path, alice.cookies)).status, 403);
	assert.equal((await api("POST", path + "/hook", owner.cookies)).status, 200);
	assert.equal((await post(payload)).status, 401);
	repo.private = true;
	assert.equal((await api("POST", path + "/sync", owner.cookies)).status, 403);
	assert.equal((await api("GET", path, owner.cookies)).data.repository, null);
	repo.private = false;
	assert.equal((await link(owner, 12345)).status, 200);
	assert.equal((await api("DELETE", path, owner.cookies)).status, 200);
	assert.equal((await link(owner, 12345)).status, 200);
	assert.equal((await api("DELETE", "github", owner.cookies)).status, 200);
	assert.equal((await portfolio()).data.github, null);
	assert.equal((await api("GET", path, owner.cookies)).data.repository, null);
	assert.equal((await post(payload)).status, 401);
});

test("sent requests are private, paginated and cancellable across request types", async () => {
	const sender = await register("OutboxSender"), peer = await register("OutboxPeer");
	const sent = async (user, page = 1) =>
		(await api("GET", "notifications/sent?limit=1&page=" + page, user.cookies)).data;
	assert.equal((await api("GET", "notifications/sent")).status, 401);
	await sendConnection(sender, peer);
	const id = await project();
	const application = await api("POST", requests + "apply", sender.cookies, {
		projectPublicId: id, message: "I can help with testing",
	});
	const alert = (await inboxFor(owner, "?type=APPLICATION_RECEIVED")).notifications
		.find(n => n.requestPublicId === application.data.collaborationRequest.publicId);
	assert.equal(alert.requestStatus, "pending");
	assert.equal(alert.requestMessage, "I can help with testing");
	const first = await sent(sender);
	assert.equal(first.pagination.hasMore, true);
	assert.equal(first.requests[0].project.publicId, id);
	assert.equal(first.requests[0].type, "APPLICATION");
	const connection = (await sent(sender, 2)).requests[0];
	assert.equal(connection.receiver.publicId, peer.publicId);
	assert.equal(connection.type, "CONNECTION");
	assert.deepEqual((await sent(peer)).requests, []);
	assert.equal((await api("PATCH", "connections/" + connection.publicId + "/cancel", sender.cookies)).status, 200);
	assert.equal((await api("PATCH", requests + first.requests[0].publicId + "/cancel", sender.cookies)).status, 200);
	assert.deepEqual((await sent(sender)).requests, []);
	const invitation = await invite(id, peer);
	const outgoing = (await sent(owner)).requests[0];
	assert.equal(outgoing.type, "INVITATION");
	assert.equal(outgoing.publicId, invitation.data.collaborationRequest.publicId);
	assert.equal((await api("PATCH", requests + outgoing.publicId + "/cancel", owner.cookies)).status, 200);
	assert.equal(await notificationCount(peer), 0);
});

test("All combines only my requests newest first before pagination", async () => {
	const me = await register("CombinedUser"), peer = await register("CombinedPeer");
	const id = await project();
	await sendConnection(me, peer);
	await apply(id, me);
	await invite(await project(), me);
	await sendConnection(owner, me);
	await sendConnection(peer, owner);
	const path = "collaboration-requests/all?limit=2&page=";
	assert.equal((await api("GET", path + 1)).status, 401);
	const first = (await api("GET", path + 1, me.cookies)).data;
	const second = (await api("GET", path + 2, me.cookies)).data;
	assert.equal(first.pagination.hasMore, true);
	assert.equal(second.pagination.hasMore, false);
	const rows = [...first.requests, ...second.requests];
	assert.deepEqual(rows.map(r => r.type), ["CONNECTION", "INVITATION", "APPLICATION", "CONNECTION"]);
	assert.equal(rows[0].receiver.publicId, me.publicId);
	assert.equal(rows[2].project.publicId, id);
	assert.equal(rows[3].receiver.publicId, peer.publicId);
	assert.equal(rows[3].sender.publicId, me.publicId);
});
