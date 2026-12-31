import { uploadLimit } from "../middlewares/http.middleware.js";
import { Router } from "express";
import multer from "multer";
import { rateLimit } from "express-rate-limit";
import authenticateUser from "../middlewares/auth.middleware.js";
import { workspaceParams } from "../validations/workspace.validation.js";
import * as controller from "../controllers/workspace.controller.js";
import { requireTeam } from "../services/workspace.service.js";

const upload = multer({
	storage: multer.memoryStorage(),
	limits: { fileSize: 2 * 1024 * 1024, files: 1, fields: 8, fieldSize: 16384 },
}).single("attachment");
const writeLimit = rateLimit({
	windowMs: 60000,
	limit: 60,
	keyGenerator: (req) => req.user.publicId,
	message: { success: false, message: "Too many messages" },
});
const privateRoute = (req, res, next) => {
	res.set("Cache-Control", "private, no-store");
	next();
};
export const workspaceRoutes = Router({ mergeParams: true });
workspaceRoutes.use(authenticateUser, privateRoute, (req, res, next) => {
	workspaceParams.parse({ publicId: req.params.publicId });
	next();
});
workspaceRoutes.get("/", controller.open);
workspaceRoutes.get("/messages", controller.history);
workspaceRoutes.post(
	"/messages",
	writeLimit,
	async (req, res, next) => {
		if (req.is("multipart/form-data")) {
			await requireTeam(req.params.publicId, req.user._id);
			return uploadLimit(req, res, next);
		}
		next();
	},
	upload,
	controller.send,
);
workspaceRoutes.get("/messages/:messageId/attachment", controller.download);
workspaceRoutes.patch("/read", controller.read);

export const conversations = Router();
conversations
	.route("/")
	.get(authenticateUser, privateRoute, controller.list)
	.post(authenticateUser, privateRoute, writeLimit, controller.open);
conversations.use("/:publicId", workspaceRoutes);
