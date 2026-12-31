import { z } from "zod";
import { publicIdValueSchema } from "./common.validation.js";

const email = z.string().trim().toLowerCase().max(254).email();
const password = z
	.string()
	.min(8)
	.max(64)
	.refine((value) => Buffer.byteLength(value) <= 72, "Password exceeds 72 bytes");
const newPassword = password
	.regex(/[A-Z]/, "Include an uppercase letter")
	.regex(/[a-z]/, "Include a lowercase letter")
	.regex(/[0-9]/, "Include a number")
	.regex(/[!@#$%^&*]/, "Include a special character");
const body = (shape) => z.object({ body: z.strictObject(shape) });
export const registerSchema = body({
	email,
	password: newPassword,
	name: z
		.string()
		.trim()
		.regex(/^[A-Za-z\s]+$/)
		.min(3)
		.max(50),
});
export const loginSchema = body({ email, password });
export const forgotSchema = body({ email });
export const resetSchema = body({ token: z.string().regex(/^[\w-]{43}$/), newPassword });
export const changeSchema = body({ currentPassword: password, newPassword });
export const deleteAccountSchema = body({ password });
export const sessionSchema = z.object({
	params: z.strictObject({
		publicId: z.union([z.literal("current"), publicIdValueSchema("SES_", "session")]),
	}),
});
