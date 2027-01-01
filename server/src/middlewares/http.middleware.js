import { randomUUID } from "node:crypto";
import { rateLimit } from "express-rate-limit";
import cors from "cors";
import helmet from "helmet";
import mongoose from "mongoose";
import { originAllowed } from "../config/environment.js";

export function limiter(limit, windowMs = 60000, options = {}) {
	return rateLimit({
		windowMs,
		limit,
		standardHeaders: "draft-7",
		legacyHeaders: false,
		message: { success: false, message: "Too many requests. Try again later." },
		...options,
	});
}
export const apiLimit = limiter(300);
export const discoveryLimit = limiter(60);
export const uploadLimit = limiter(10);
export const sessionLimit = limiter(30);
export const loginLimit = limiter(10, 15 * 60000, { skipSuccessfulRequests: true });
export const signupLimit = limiter(
	process.env.NODE_ENV === "production" ? 10 : 100,
	15 * 60000,
);

export function installHttpPolicy(app) {
	const production = process.env.NODE_ENV === "production";
	app.disable("x-powered-by");
	app.set("trust proxy", Number(process.env.TRUST_PROXY_HOPS || 0));
	app.use(
		helmet({
			strictTransportSecurity: production
				? { maxAge: 31536000, includeSubDomains: false }
				: false,
		}),
	);
	app.use((req, res, next) => {
		req.id = randomUUID();
		res.set({ "X-Request-Id": req.id, "Cache-Control": "private, no-store" });
		if (production) {
			const start = performance.now();
			res.once("finish", () =>
				console.log(
					JSON.stringify({
						event: "request",
						requestId: req.id,
						method: req.method,
						route: req.route?.path,
						status: res.statusCode,
						durationMs: Math.round(performance.now() - start),
					}),
				),
			);
		}
		next();
	});
	app.get("/health/live", (_req, res) =>
		res.json({ status: "alive", localDemo: app.locals.localDemo }),
	);
	app.get("/health/ready", async (_req, res) => {
		try {
			if (app.locals.draining || mongoose.connection.readyState !== 1) throw new Error();
			await mongoose.connection.db.admin().command({ ping: 1 }, { timeoutMS: 2000 });
			res.json({ status: "ready" });
		} catch {
			res.status(503).json({ status: "unavailable" });
		}
	});
	app.use((req, res, next) => {
		if (app.locals.draining)
			return res.status(503).json({ success: false, message: "Server shutting down" });
		// Public SPA links and OAuth callbacks can arrive from another site.
		const navigation = req.method === "GET" && req.headers.accept?.includes("text/html") &&
			!/^\/(api|socket\.io|health)(\/|$)/i.test(req.path);
		if (!navigation && !originAllowed(req))
			return res.status(403).json({ success: false, message: "Origin not allowed" });
		next();
	});
	app.use(
		cors({
			origin: true,
			credentials: true,
			methods: ["GET", "HEAD", "POST", "PATCH", "DELETE"],
			allowedHeaders: ["Content-Type"],
			exposedHeaders: ["X-Request-Id", "Retry-After"],
			maxAge: 600,
		}),
	);
	app.use("/api", apiLimit);
	app.use(
		["/api/projects/search", "/api/users/search", "/api/recommendations"],
		discoveryLimit,
	);
}
