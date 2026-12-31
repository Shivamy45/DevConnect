import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import ApiError from "../utils/ApiError.js";
import User from "../models/user.model.js";

const id = z.number().int().positive();
const login = z.string().regex(/^[a-z0-9-]{1,39}$/i);
const identity = z.object({ id, login });
const repo = z.object({
	id,
	owner: identity,
	name: z.string().regex(/^[a-z0-9._-]{1,100}$/i),
	private: z.literal(false),
	language: z.string().nullish(),
	default_branch: z.string(),
});
export const random = () => randomBytes(32).toString("base64url");
const digest = (s) => createHash("sha256").update(s).digest("base64url");
export const configured = () =>
	Boolean(
		process.env.GITHUB_CLIENT_ID &&
			process.env.GITHUB_CLIENT_SECRET &&
			process.env.CLIENT_ORIGIN,
	);
const callback = () => process.env.CLIENT_ORIGIN + "/settings/github";

async function request(url, options = {}) {
	try {
		const response = await fetch(url, {
			redirect: "error",
			signal: AbortSignal.timeout(4500),
			...options,
			headers: { Accept: "application/json", "User-Agent": "DevConnect", ...options.headers },
		});
		if ([403, 429].includes(response.status))
			throw new ApiError(429, "GitHub is limiting requests. Try again later.");
		if (response.status === 404)
			throw new ApiError(404, "This public repository is unavailable.");
		if (response.status === 409 && url.includes("/commits?")) return [];
		if (!response.ok) throw new Error();
		return await response.json();
	} catch (error) {
		if (error instanceof ApiError) throw error;
		throw new ApiError(502, "GitHub did not respond. Try again shortly.");
	}
}
export function publicRead(path) {
	if (!configured()) throw new ApiError(503, "GitHub is not configured on this server.");
	const credentials = Buffer.from(
		process.env.GITHUB_CLIENT_ID + ":" + process.env.GITHUB_CLIENT_SECRET,
	).toString("base64");
	return request("https://api.github.com" + path, {
		headers: { Authorization: "Basic " + credentials },
	});
}
export async function begin(user, session) {
	if (!configured()) throw new ApiError(503, "GitHub is not configured on this server.");
	const state = random(),
		verifier = random();
	await User.updateOne(
		{ _id: user },
		{
			$set: {
				githubPending: {
					state: digest(state),
					verifier,
					session,
					expires: new Date(Date.now() + 600000),
				},
			},
		},
		{ timestamps: false },
	);
	const query = new URLSearchParams({
		client_id: process.env.GITHUB_CLIENT_ID,
		redirect_uri: callback(),
		state,
		scope: "",
		code_challenge: digest(verifier),
		code_challenge_method: "S256",
	});
	return "https://github.com/login/oauth/authorize?" + query;
}
export async function exchange(user, session, input) {
	const { code, state } = z
		.strictObject({ code: z.string().min(1).max(256), state: z.string().length(43) })
		.parse(input);
	const record = await User.findOneAndUpdate(
		{
			_id: user,
			"githubPending.state": digest(state),
			"githubPending.session": session,
			"githubPending.expires": { $gt: new Date() },
		},
		{ $unset: { githubPending: 1 } },
		{ timestamps: false },
	).select("+githubPending");
	if (!record || !configured())
		throw new ApiError(400, "GitHub authorization expired. Start again.");
	const token = await request("https://github.com/login/oauth/access_token", {
		method: "POST",
		body: new URLSearchParams({
			client_id: process.env.GITHUB_CLIENT_ID,
			client_secret: process.env.GITHUB_CLIENT_SECRET,
			code,
			code_verifier: record.githubPending.verifier,
			redirect_uri: callback(),
		}),
	});
	if (!token.access_token)
		throw new ApiError(400, "GitHub did not approve this connection. Start again.");
	// Use the credential only to verify the account. Subsequent repository reads are public.
	return identity.parse(
		await request("https://api.github.com/user", {
			headers: { Authorization: "Bearer " + token.access_token },
		}),
	);
}
function metadata(r) {
	return {
		id: r.id,
		ownerId: r.owner.id,
		fullName: r.owner.login + "/" + r.name,
		branch: r.default_branch,
		language: r.language || "",
	};
}
export async function listRepos(read, account, page) {
	const rows = await read(
		"/users/" +
			encodeURIComponent(account.login) +
			"/repos?type=owner&sort=pushed&per_page=30&page=" +
			page,
	);
	return {
		repos: rows
			.filter((r) => !r.private && r.owner.id === account.id)
			.map((r) => metadata(repo.parse(r))),
		more: rows.length === 30,
	};
}
export async function snapshot(read, repoId, ownerId) {
	const raw = await read("/repositories/" + repoId);
	if (raw.private !== false || raw.owner?.id !== ownerId || raw.id !== repoId)
		throw new ApiError(
			403,
			"Select a public repository owned by the connected GitHub account.",
		);
	const meta = metadata(repo.parse(raw));
	const base = "/repos/" + meta.fullName;
	const [commits, pulls] = await Promise.all([
		read(base + "/commits?per_page=100"),
		read(base + "/pulls?state=all&sort=updated&direction=desc&per_page=100"),
	]);
	const events = [
		...commits.map((c) => ({
			type: "commit",
			key: c.sha,
			title: c.commit.message.split("\n")[0].slice(0, 180),
			date: c.commit.author?.date || c.commit.committer?.date,
			authorId: c.author?.id,
			author: c.author?.login,
		})),
		...pulls.map((p) => ({
			type: "pull",
			key: String(p.number),
			state: p.merged_at ? "merged" : p.state,
			title: p.title.slice(0, 180),
			date: p.merged_at || p.created_at,
			authorId: p.user?.id,
			author: p.user?.login,
		})),
	]
		.filter((e) => e.date && Number.isFinite(Date.parse(e.date)))
		.sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
	return { ...meta, events, syncedAt: new Date() };
}
