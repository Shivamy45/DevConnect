import User from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";

export async function lockAccounts(...ids) {
	const result = await User.updateMany(
		{ _id: { $in: ids } },
		{ $inc: { __v: 1 } },
		{ timestamps: false },
	);
	if (result.matchedCount !== ids.length)
		throw new ApiError(409, "Account no longer available");
}
