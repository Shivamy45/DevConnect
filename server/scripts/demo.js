// Explicit local preview only. Never seed the configured application database.
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import { Writable } from "node:stream";
import mongoose from "mongoose";
import bcrypt from "bcrypt";
import { nanoid } from "nanoid";
import { entries } from "../../client/src/services/sampleEntries.js";
import { startReplica } from "./replica.js";

if (process.env.NODE_ENV === "production") throw new Error("The demo is local only.");
const dir = await mkdtemp(join(tmpdir(), "devconnect-demo-"));
const replica = await startReplica(dir, 27978);
async function cleanup() {
	await replica.stop();
	await rm(dir, { recursive: true });
}
try {
	Object.assign(process.env, {
		NODE_ENV: "development",
		HOST: "127.0.0.1",
		PORT: "3000",
		MONGO_URI: replica.uri,
		ACCESS_SECRET_KEY: randomBytes(32).toString("hex"),
		REFRESH_SECRET_KEY: randomBytes(32).toString("hex"),
		CLIENT_ORIGIN: "",
		TRUST_PROXY_HOPS: "0",
		SMTP_URL: "",
		MAIL_FROM: "",
		CLAMAV_SOCKET: "",
		CLOUDINARY_NAME: "demo",
		CLOUDINARY_API_KEY: "demo",
		CLOUDINARY_API_SECRET: "demo",
	});
	const { default: cloud } = await import("../src/config/cloudinary.js");
	cloud.uploader.upload = async (_, options) => ({
		public_id: options.public_id,
		secure_url: "",
	});
	cloud.uploader.destroy = async () => {};
	cloud.uploader.upload_stream = (options, done) => {
		const chunks = [];
		return new Writable({
			write(chunk, _, next) {
				chunks.push(chunk);
				next();
			},
			final(next) {
				done(null, {
					public_id: options.public_id,
					secure_url: "data:image/webp;base64," + Buffer.concat(chunks).toString("base64"),
				});
				next();
			},
		});
	};

	const { default: User } = await import("../src/models/user.model.js");
	const { default: Skill } = await import("../src/models/skill.model.js");
	const { default: Project } = await import("../src/models/project.model.js");
	const { createCollaborationInvitation } = await import(
		"../src/services/collaborationRequest.service.js"
	);
	const { startServer } = await import("../server.js");
	await startServer(cleanup, async () => {
		const users = [],
			projects = [],
			skills = new Map();
		const password = await bcrypt.hash("Demo1234!", 10);
		for (const [
			i,
			[title, description, stack, name, username, role, bio],
		] of entries.entries()) {
			const ids = [];
			for (const label of stack.split(",")) {
				const key = label.toLowerCase();
				if (!skills.has(key))
					skills.set(
						key,
						(await Skill.findOne({ name: key })) ??
							(await Skill.create({
								publicId: "SKL_" + nanoid(12),
								name: key,
								category: "GENERAL",
							})),
					);
				ids.push(skills.get(key)._id);
			}
			const owner = await User.create({
				publicId: "USR_" + nanoid(12),
				email: (["demo", "teammate"][i] || username) + "@example.com",
				name,
				username,
				bio,
				password,
				skills: ids.map((skill) => ({ skill, level: "INTERMEDIATE" })),
			});
			users.push(owner);
			projects.push(
				await Project.create({
					publicId: "PRJ_" + nanoid(12),
					title,
					description,
					owner: owner._id,
					requiredSkills: ids,
					maxMembers: 4,
					openings: [
						{
							publicId: "OPN_" + nanoid(12),
							title: role,
							skills: [{ skill: ids[0], level: "INTERMEDIATE", weight: 3 }],
						},
					],
					createdAt: new Date(Date.now() - [2, 4, 6, 10, 16, 22, 30, 52, 80][i] * 3600000),
				}),
			);
		}
		await Project.updateOne(
			{ _id: projects[0]._id },
			{ $push: { members: { userId: users[2]._id } } },
		);

		async function seedBoard(project, owner, member) {
			const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
			const milestones = [
				{ id: nanoid(12), title: "Editor beta", due: day(6) },
				{ id: nanoid(12), title: "Public preview", due: day(15) },
			];
			const tasks = [
				["Test keyboard navigation", "High", "todo", 1, owner, 0],
				["Review mobile toolbar", "Medium", "todo", 4, member, 0],
				["Write the onboarding guide", "Low", "todo", 11, owner, 1],
				["Sync the Markdown preview", "High", "doing", 2, owner, 0],
				["Add dark mode to code blocks", "Medium", "doing", 5, member, 0],
				["Set up the editor test suite", "Medium", "done", -2, owner, 0],
				["Agree on document shortcuts", "Low", "done", -1, member, 0],
			].map(([title, priority, status, n, person, i]) => ({
				id: nanoid(12),
				title,
				priority,
				status,
				due: day(n),
				assignee: person.publicId,
				milestone: milestones[i].id,
				description: "",
				...(status === "done" ? { completedAt: new Date(day(n)) } : {}),
			}));
			await Project.updateOne(
				{ _id: project._id, board: { $exists: false } },
				{ $set: { board: { revision: 0, milestones, tasks } } },
			);
		}
		await seedBoard(projects[0], users[0], users[2]);
		await createCollaborationInvitation(users[1]._id, {
			projectPublicId: projects[1].publicId,
			username: users[0].username,
			message: "Interested in helping with the dashboard?",
		});
		const { default: Connection } = await import("../src/models/connection.model.js");
		const { startRoom, pairFilter } = await import("../src/services/rooms.js");
		const { sendMessage } = await import("../src/services/workspace.service.js");
		const contacts = [];
		for (const peer of users.slice(2, 6)) {
			if (await Connection.exists(pairFilter(users[0]._id, peer._id))) continue;
			await Connection.create({
				publicId: "CON_" + nanoid(12),
				sender: users[0]._id,
				receiver: peer._id,
				status: "accepted",
			});
			contacts.push(peer);
		}
		if (contacts.length >= 2) {
			const id = users[0]._id;
			const direct = await startRoom(id, {
				kind: "direct",
				participants: [contacts[0].publicId],
			});
			const group = await startRoom(id, {
				kind: "group",
				title: "Design review",
				participants: contacts.slice(0, 2).map((p) => p.publicId),
			});
			for (const [room, person, content] of [
				[group, contacts[0], "Can we review the editor on mobile today?"],
				[group, users[0], "Yes, I’ll bring the latest build."],
				[group, contacts[1], "I can test keyboard navigation too."],
				[direct, contacts[0], "I tried the new Markdown preview on my phone."],
				[direct, users[0], "How did the code blocks look?"],
				[direct, contacts[0], "Much better! The long lines scroll inside the block now."],
				[direct, users[0], "Great, I’ll add that to the release notes."],
				[direct, contacts[0], "Want me to check the dark theme too?"],
			])
				await sendMessage(room, person._id, { content });
		}
		const { default: app } = await import("../src/app.js");
		app.locals.localDemo = true;
		app.locals.githubDemo = (await import("./github-demo.js")).githubDemo;
	});
} catch (error) {
	await mongoose.disconnect();
	await cleanup();
	throw error;
}
