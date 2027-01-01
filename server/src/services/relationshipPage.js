import { z } from "zod";

export const relationshipOptions = z.strictObject({
	page: z.coerce.number().int().min(1).max(1000).default(1),
	limit: z.coerce.number().int().min(1).max(50).default(20),
});

export async function relationshipPage(query, params, key, toDTO) {
	const { page, limit } = relationshipOptions.parse(params);
	const rows = await query
		.sort({ createdAt: -1, _id: -1 })
		.skip((page - 1) * limit)
		.limit(limit + 1);
	return {
		[key]: rows.slice(0, limit).map(toDTO),
		pagination: { page, limit, hasMore: rows.length > limit },
	};
}
