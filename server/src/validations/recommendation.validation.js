import { z } from "zod";
const query = (shape) => z.object({ query: z.strictObject(shape) });
const page = z.coerce.number().int().min(1).max(1000).default(1);
const limit = z.coerce.number().int().min(1).max(50).default(10);
export const overviewSchema = query({
	limit: z.coerce.number().int().min(1).max(10).default(3),
});
export const projectsSchema = query({ page, limit });
export const developersSchema = query({
	page,
	limit,
	mode: z.enum(["collaboration", "mentorship", "exchange"]).default("collaboration"),
});
