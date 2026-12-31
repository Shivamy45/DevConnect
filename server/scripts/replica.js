import mongoose from "mongoose";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";

export async function startReplica(directory, port) {
	await mkdir(directory, { recursive: true });
	const host = "127.0.0.1:" + port;
	const uri = "mongodb://" + host + "/devconnect";
	const child = spawn(
		"mongod",
		[
			"--bind_ip",
			"127.0.0.1",
			"--port",
			String(port),
			"--replSet",
			"devconnect",
			"--dbpath",
			directory,
			"--logpath",
			directory + "/mongod.log",
			"--logappend",
		],
		{ stdio: "inherit" },
	);
	await once(child, "spawn");
	const terminate = () => child.kill("SIGTERM");
	process.once("exit", terminate);
	child.once("exit", () => process.off("exit", terminate));
	const stop = async () => {
		if (child.exitCode !== null || child.signalCode) return;
		const exit = once(child, "exit");
		child.kill("SIGTERM");
		await exit;
	};
	const client = new mongoose.mongo.MongoClient(uri, {
		directConnection: true,
		serverSelectionTimeoutMS: 10000,
	});
	try {
		const admin = client.db("admin");
		const { argv } = await admin.command({ getCmdLineOpts: 1 });
		if (!argv.includes(directory) || child.exitCode !== null) {
			throw new Error("MongoDB port already in use");
		}
		const hello = await admin.command({ hello: 1 });
		if (!hello.setName) {
			await admin.command({
				replSetInitiate: {
					_id: "devconnect",
					members: [{ _id: 0, host }],
				},
			});
		}
		for (let i = 0; i < 100; i++) {
			if ((await admin.command({ hello: 1 })).isWritablePrimary) {
				return { uri: uri + "?replicaSet=devconnect", stop };
			}
			await delay(100);
		}
		throw new Error("Local MongoDB primary unavailable");
	} catch (error) {
		await stop();
		throw error;
	} finally {
		await client.close();
	}
}
