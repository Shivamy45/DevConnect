import { z } from "zod";
import { publicIdValueSchema } from "./common.validation.js";

const projectId = z.union([
	publicIdValueSchema("PRJ_", "project"),
	publicIdValueSchema("CHT_", "conversation"),
]);
const contact = publicIdValueSchema("USR_", "contact");
export const createRoom = z.discriminatedUnion("kind", [
	z.strictObject({ kind: z.literal("direct"), participants: z.array(contact).length(1) }),
	z.strictObject({
		kind: z.literal("group"),
		title: z.string().trim().min(1).max(64),
		participants: z.array(contact).min(2).max(49),
	}),
]);
export const projectKey = z.strictObject({ projectPublicId: projectId });
export const messageInput = z.strictObject({
	content: z.string().trim().max(4000).default(""),
	links: z
		.array(z.url({ protocol: /^https?$/ }).max(2048))
		.max(5)
		.default([]),
	clientMessageId: z
		.string()
		.regex(/^[a-zA-Z0-9_-]{1,80}$/)
		.optional(),
});
export const readInput = z.strictObject({ through: z.number().int().nonnegative() });
export const workspaceParams = z.strictObject({ publicId: projectId });
export const attachmentParams = workspaceParams.extend({
	messageId: publicIdValueSchema("MSG_", "message"),
});
const limit = z.coerce.number().int().min(1).max(50);
export const listQuery = z.strictObject({
	page: z.coerce.number().int().min(1).max(1000).default(1),
	limit: limit.default(10),
});
export const historyQuery = z
	.strictObject({
		before: z.coerce.number().int().positive().optional(),
		after: z.coerce.number().int().nonnegative().optional(),
		limit: limit.default(30),
	})
	.refine((q) => q.before === undefined || q.after === undefined, "Choose before or after");
