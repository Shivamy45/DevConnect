import { Router } from "express";
import { z } from "zod";
import authenticateUser from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validation.middleware.js";
import { publicIdParamSchema } from "../validations/common.validation.js";
import { titles } from "../models/notification.model.js";
import {
	inbox,
	sentRequests,
	unreadCount,
	markOne,
	markAll,
} from "../services/notification.service.js";

const router = Router();
const listSchema = z.object({
	query: z.strictObject({
		page: z.coerce.number().int().min(1).max(1000).default(1),
		limit: z.coerce.number().int().min(1).max(50).default(20),
		unread: z
			.enum(["true", "false"])
			.default("false")
			.transform((v) => v === "true"),
		type: z.enum(Object.keys(titles)).optional(),
	}),
});
router.use(authenticateUser, (req, res, next) => {
	res.set("Cache-Control", "private, no-store");
	next();
});
router.get("/", validate(listSchema), async (req, res) => {
	res.json({ success: true, data: await inbox(req.user._id, req.validatedQuery) });
});
const sentSchema = z.object({ query: listSchema.shape.query.pick({ page: true, limit: true }) });
router.get("/sent", validate(sentSchema), async (req, res) => {
	res.json({ success: true, data: await sentRequests(req.user._id, req.validatedQuery) });
});
router.get("/unread-count", async (req, res) => {
	res.json({ success: true, data: { unreadCount: await unreadCount(req.user._id) } });
});
router.patch("/read-all", async (req, res) => {
	res.json({ success: true, data: await markAll(req.user._id) });
});
router.patch(
	"/:publicId/read",
	validate(publicIdParamSchema("NTF_", "notification")),
	async (req, res) => {
		res.json({ success: true, data: await markOne(req.user._id, req.params.publicId) });
	},
);
export default router;
