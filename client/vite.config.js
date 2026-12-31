import process from "node:process";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

const target = process.env.DEVCONNECT_API || "http://127.0.0.1:3000";
export default defineConfig({
	plugins: [
		react(),
		tailwindcss(),
		{
			name: "exclude-preview-data",
			apply: "build",
			generateBundle(_, bundle) {
				for (const chunk of Object.values(bundle)) {
					if (
						chunk.type === "chunk" &&
						Object.keys(chunk.modules).some((id) =>
							/\/services\/sample(s|Entries)\.js$/.test(id),
						)
					)
						this.error("Development sample data cannot be deployed.");
				}
			},
		},
		{
			name: "local-api-status",
			apply: "serve",
			configureServer(server) {
				server.middlewares.use("/__dev/status", async (_req, res) => {
					const status = await fetch(new URL("/health/live", target), {
						signal: AbortSignal.timeout(1600),
					})
						.then(async (r) => ({ online: r.ok, demo: (await r.json()).localDemo === true }))
						.catch(() => ({ online: false }));
					res.setHeader("Content-Type", "application/json");
					res.end(JSON.stringify(status));
				});
			},
		},
	],
	server: { proxy: { "/api": { target }, "/socket.io": { target, ws: true } } },
});
