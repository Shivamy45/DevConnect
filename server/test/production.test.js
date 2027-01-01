import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { startReplica } from "../scripts/replica.js";
import { configurationProblems } from "../src/config/environment.js";
import { scanAttachment } from "../src/services/attachmentScan.js";
import { rankedPage } from "../src/services/matching.service.js";

const origin = "https://app.example.com";
const settings = {
	NODE_ENV: "production",
	HOST: "127.0.0.1",
	CLAMAV_SOCKET: "",
	TRUST_PROXY_HOPS: "0",
	CLIENT_ORIGIN: origin,
	ACCESS_SECRET_KEY: randomBytes(32).toString("hex"),
	REFRESH_SECRET_KEY: randomBytes(32).toString("hex"),
	SMTP_URL: "smtps://smtp.example.com",
	MAIL_FROM: "sender@example.com",
	CLOUDINARY_NAME: "test",
	CLOUDINARY_API_KEY: "test",
	CLOUDINARY_API_SECRET: "test",
};
async function freePort() {
	const probe = createServer().listen(0, settings.HOST);
	await once(probe, "listening");
	const { port } = probe.address();
	probe.close();
	return port;
}

test("production preflight identifies invalid settings without exposing their values", () => {
	const noEmail = { ...settings, PORT: "10000", MONGO_URI: "mongodb://localhost/devconnect", SMTP_URL: "" };
	assert.deepEqual(configurationProblems(noEmail), ["SMTP_URL"]);
	assert.deepEqual(configurationProblems({ ...noEmail, ALLOW_MISSING_EMAIL: "true" }), []);
	assert.deepEqual(configurationProblems({ ...noEmail, BREVO_API_KEY: "example" }), []);
	const bad = {
		...settings,
		PORT: "65536",
		CLIENT_ORIGIN: "http://app.example.com",
		MONGO_URI: "",
		ACCESS_SECRET_KEY: "weak",
		REFRESH_SECRET_KEY: "weak",
		SMTP_URL: "",
		TRUST_PROXY_HOPS: "true",
	};
	assert.deepEqual(configurationProblems(bad).sort(), [
		"ACCESS_SECRET_KEY",
		"CLIENT_ORIGIN",
		"MONGO_URI",
		"PORT",
		"REFRESH_SECRET_KEY",
		"SMTP_URL",
		"TRUST_PROXY_HOPS",
	]);
});

test("production server startup, HTTP policy, authentication limits and graceful shutdown", async (t) => {
	const dir = await mkdtemp(join(tmpdir(), "dc-production-"));
	let child,
		replica,
		logs = "";
	async function stop() {
		if (!child || child.exitCode !== null || child.signalCode) return;
		const exit = once(child, "exit");
		child.kill("SIGTERM");
		await exit;
	}
	try {
		replica = await startReplica(dir, await freePort());
		const password = "Secret123!",
			email = "smoke@example.com";
		const client = new mongoose.mongo.MongoClient(replica.uri);
		try {
			await client
				.db()
				.collection("users")
				.insertOne({
					publicId: "USR_abcdefghijkl",
					name: "Smoke",
					email,
					username: "smoke",
					password: await bcrypt.hash(password, 10),
				});
		} finally {
			await client.close();
		}
		const port = await freePort();
		child = spawn(process.execPath, ["server.js"], {
			env: { ...process.env, ...settings, MONGO_URI: replica.uri, PORT: String(port) },
		});
		for (const stream of [child.stdout, child.stderr])
			stream.on("data", (chunk) => (logs += chunk));
		await t.waitFor(
			() => assert.ok(logs.includes('"event":"listening"') || child.exitCode !== null),
			{ timeout: 15000 },
		);
		assert.equal(child.exitCode, null, logs);
		const get = (path, options) => fetch("http://127.0.0.1:" + port + path, options);
		assert.equal((await get("/api/not-a-route")).status, 404);
		if (await import("node:fs").then(fs => fs.existsSync("../client/dist/index.html"))) {
			const headers = { "sec-fetch-site": "cross-site", accept: "text/html" };
			assert.equal((await get("/api/auth/me", { headers })).status, 403);
			const profile = await get("/profile/example", { headers });
			assert.equal(profile.status, 200);
			assert.match(await profile.text(), /<title>DevConnect<\/title>/);
		}
		const live = await get("/health/live");
		assert.equal(live.status, 200);
		assert.equal(live.headers.has("x-powered-by"), false);
		for (const name of [
			"x-request-id",
			"content-security-policy",
			"strict-transport-security",
		])
			assert.ok(live.headers.has(name));
		assert.match(live.headers.get("cache-control"), /no-store/);
		assert.equal((await get("/health/ready")).status, 200);
		const path = "/api/auth/login";
		const cors = await get(path, {
			method: "OPTIONS",
			headers: { origin, "access-control-request-method": "POST" },
		});
		assert.equal(cors.status, 204);
		assert.equal(cors.headers.get("access-control-allow-origin"), origin);
		assert.equal(cors.headers.get("access-control-allow-credentials"), "true");
		assert.equal(
			(await get(path, { method: "POST", headers: { origin: "https://other.example" } }))
				.status,
			403,
		);
		assert.equal((await get("/api/skills", { method: "POST" })).status, 401);
		assert.equal((await get("/api/missing?token=secretMarker")).status, 404);
		const login = (body) =>
			get(path, {
				method: "POST",
				body,
				headers: { origin, "content-type": "application/json" },
			});
		const invalid = await login("{");
		assert.equal(invalid.status, 400);
		assert.equal((await invalid.json()).stack, undefined);
		assert.equal((await login("x".repeat(65537))).status, 413);
		const signedIn = await login(JSON.stringify({ email, password }));
		assert.equal(signedIn.status, 200);
		const cookies = signedIn.headers.getSetCookie();
		assert.equal(cookies.length, 2);
		for (const cookie of cookies)
			assert.match(cookie, /HttpOnly; Secure; SameSite=Strict/i);
		const cookie = cookies.map((item) => item.split(";")[0]).join("; ");
		const project = await get("/api/projects", {
			method: "POST",
			headers: { origin, cookie, "content-type": "application/json" },
			body: JSON.stringify({ title: "Production check" }),
		});
		assert.equal(project.status, 201);
		const id = (await project.json()).data.project.publicId;
		const body = new FormData();
		body.append("attachment", new Blob(["test"]), "test.txt");
		assert.equal(
			(
				await get("/api/projects/" + id + "/workspace/messages", {
					method: "POST",
					headers: { origin, cookie },
					body,
				})
			).status,
			503,
		);
		for (let i = 0; i < 10; i++) assert.equal((await login("{}")).status, 400);
		const rejected = await login("{}");
		assert.equal(rejected.status, 429);
		assert.ok(rejected.headers.has("retry-after"));
		await stop();
		assert.equal(child.exitCode, 0);
		assert.match(logs, /"event":"stopped"/);
		for (const value of [
			password,
			email,
			"secretMarker",
			settings.ACCESS_SECRET_KEY,
			cookies[0].split(";")[0],
		])
			assert.ok(!logs.includes(value));
	} finally {
		await stop();
		await replica?.stop();
		await rm(dir, { recursive: true });
	}
});

test("ranking bounds retained results before scanning", () => {
	assert.throws(() => rankedPage({}, 21, 50, () => {}), { statusCode: 400 });
});
test("production attachment scans accept only clean results and fail closed", async () => {
	const dir = await mkdtemp(join(tmpdir(), "dc-av-"));
	const env = { NODE_ENV: "production", CLAMAV_SOCKET: join(dir, "av.sock") };
	const bytes = Buffer.from("hello");
	let result = "stream: OK\0";
	const scanner = createServer((socket) => {
		let data = Buffer.alloc(0);
		socket.on("data", (chunk) => {
			data = Buffer.concat([data, chunk]);
			if (data.length < 23) return;
			assert.equal(data.toString("ascii", 0, 10), "zINSTREAM\0");
			assert.equal(data.readUInt32BE(10), 5);
			assert.deepEqual(data.subarray(14, 19), bytes);
			assert.equal(data.readUInt32BE(19), 0);
			socket.end(result);
		});
	});
	try {
		await assert.rejects(scanAttachment(bytes, { NODE_ENV: "production" }), {
			statusCode: 503,
		});
		await assert.rejects(scanAttachment(bytes, env), { statusCode: 503 });
		scanner.listen(env.CLAMAV_SOCKET);
		await once(scanner, "listening");
		await scanAttachment(bytes, env);
		result = "stream: test FOUND\0";
		await assert.rejects(scanAttachment(bytes, env), { statusCode: 400 });
		result = "stream: scan ERROR\0";
		await assert.rejects(scanAttachment(bytes, env), { statusCode: 503 });
	} finally {
		scanner.close();
		await rm(dir, { recursive: true, force: true });
	}
});
