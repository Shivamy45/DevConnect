import "dotenv/config";
import { pathToFileURL } from "node:url";
import { once } from "node:events";
import mongoose from "mongoose";
import { configurationProblems } from "./src/config/environment.js";

export async function startServer(cleanup = async () => {}, initialize) {
	if (process.env.RENDER_EXTERNAL_URL && !process.env.CLIENT_ORIGIN)
		process.env.CLIENT_ORIGIN = process.env.RENDER_EXTERNAL_URL;
	const problems = configurationProblems(process.env);
	if (problems.length) {
		console.error("Missing or invalid settings: " + problems.join(", "));
		await cleanup();
		process.exitCode = 1;
		return;
	}
	let http, io, app;
	let shutdown;
	const stop = () => {
		if (shutdown) return shutdown;
		shutdown = (async () => {
			const deadline = setTimeout(() => process.exit(1), 15000).unref();
			try {
				if (app) app.locals.draining = true;
				if (io) await io.close();
				await mongoose.disconnect();
				await cleanup();
				console.log(JSON.stringify({ event: "stopped" }));
			} catch {
				console.error("Shutdown failed");
				process.exitCode = 1;
			} finally {
				clearTimeout(deadline);
			}
		})();
		return shutdown;
	};
	try {
		const { default: connectDatabase } = await import("./src/db/connect.js");
		const { createChatServer } = await import("./src/realtime.js");
		({ default: app } = await import("./src/app.js"));
		await connectDatabase();
		await initialize?.();
		({ server: http, io } = createChatServer());
		http.requestTimeout = 30000;
		http.headersTimeout = 15000;
		http.keepAliveTimeout = 5000;
		http.listen(Number(process.env.PORT), process.env.HOST || "127.0.0.1");
		await once(http, "listening");
		for (const signal of ["SIGINT", "SIGTERM"]) process.once(signal, stop);
		console.log(JSON.stringify({ event: "listening", port: http.address().port }));
	} catch (error) {
		const reason =
			error.code === "REPLICA_REQUIRED"
				? "MongoDB replica set required"
				: error.code === "EADDRINUSE"
					? "Port already in use"
					: "Check database connectivity, indexes and configuration";
		console.error("Startup failed. " + reason);
		process.exitCode = 1;
		await stop();
	}
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
	await startServer();
