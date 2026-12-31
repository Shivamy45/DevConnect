import githubRoutes, { webhook } from "./routes/github.routes.js";
import workRoutes from "./routes/work.routes.js";
import notificationRoutes from "./routes/notification.routes.js";
import { conversations, workspaceRoutes } from "./routes/workspace.routes.js";
import recommendationRoutes from "./routes/recommendation.routes.js";
import sessionRoutes from "./routes/session.routes.js";
import express from "express";
import cookieParser from "cookie-parser";
import { installHttpPolicy } from "./middlewares/http.middleware.js";
import userRoutes from "./routes/user.routes.js";
import authRoutes from "./routes/auth.routes.js";
import connectionRoutes from "./routes/connection.routes.js";
import projectRoutes from "./routes/project.routes.js";
import skillRoutes from "./routes/skill.routes.js";
import collaborationRequestRoutes from "./routes/collaborationRequest.routes.js";
import { errorMiddleware } from "./middlewares/error.middleware.js";

const app = express();
installHttpPolicy(app);
app.use(cookieParser());
app.post(
	"/api/github/hooks/:id",
	express.raw({ type: "application/json", limit: "2mb", inflate: false }),
	webhook,
);

app.use(express.json({ limit: "64kb", inflate: false }));
app.use(
	express.urlencoded({
		extended: false,
		limit: "32kb",
		parameterLimit: 80,
		inflate: false,
	}),
);

app.use("/api/github", githubRoutes);
app.use("/api/work", workRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/recommendations", recommendationRoutes);
app.use("/api/sessions", sessionRoutes);
app.use("/api/auth", authRoutes);
app.use("/api/collaboration-requests", collaborationRequestRoutes);
app.use("/api/connections", connectionRoutes);
app.use("/api/conversations", conversations);
app.use("/api/projects/:publicId/workspace", workspaceRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/skills", skillRoutes);
app.use("/api/users", userRoutes);

app.use((_req, res) => res.status(404).json({ success: false, message: "Route not found" }));
app.use(errorMiddleware);

export default app;
