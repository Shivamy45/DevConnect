import { matchingContext, searchPage, developerMatch } from "./matching.service.js";
import userModel from "../models/user.model.js";
import ApiError from "../utils/ApiError.js";

import { resolveSkills } from "./skill.service.js";
import {
	toAvatarUpdateDTO,
	toMeUserDTO,
	toPublicUserDTO,
	toUsernameUpdateDTO,
	toUserSearchDTO,
} from "../dtos/user.dto.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const userSkillPopulate = "skills.skill wantToLearn.skill";

const sortOptions = {
	best_match: { username: 1 },
	username_asc: { username: 1 },
	username_desc: { username: -1 },
};

export const getProfile = async (publicId) => {
	const user = await userModel
		.findOne({ publicId })
		.select("-password -refreshTokens")
		.populate(userSkillPopulate);
	if (!user) {
		throw new ApiError(404, "User not found");
	}
	return {
		user: toMeUserDTO(user),
	};
};

export const getUserProfile = async (username) => {
	const filter = /^USR_[a-zA-Z0-9_-]{12}$/.test(username)
		? { publicId: username }
		: { username };
	const user = await userModel
		.findOne(filter)
		.select("-password -refreshTokens -email")
		.populate(userSkillPopulate);

	if (!user) {
		throw new ApiError(404, "User not found");
	}
	return {
		user: toPublicUserDTO(user),
	};
};

export const updateProfile = async (publicId, newData) => {
	const allowedFields = [
		"name",
		"bio",
		"education",
		"developerType",
		"skills",
		"wantToLearn",
		"externalLinks",
	];
	const updateData = {};

	for (const key of allowedFields) {
		if (newData[key] !== undefined) {
			updateData[key] = newData[key];
		}
	}

	if (Object.keys(updateData).length === 0) {
		throw new ApiError(400, "No valid fields provided");
	}

	if (updateData.skills !== undefined) {
		updateData.skills = await resolveSkills(updateData.skills);
	}

	if (updateData.wantToLearn !== undefined) {
		updateData.wantToLearn = await resolveSkills(updateData.wantToLearn);
	}

	const user = await userModel
		.findOneAndUpdate(
			{ publicId },
			{ $set: updateData },
			{ returnDocument: "after", runValidators: true },
		)
		.select("-password -refreshTokens")
		.populate(userSkillPopulate);

	if (!user) {
		throw new ApiError(404, "User not found");
	}
	return {
		user: toMeUserDTO(user),
	};
};

export const updateUsername = async (publicId, newUsername) => {
	const user = await userModel.findOne({ publicId });
	if (!user) {
		throw new ApiError(404, "User not found");
	}
	newUsername = newUsername.trim().toLowerCase();
	if (user.username === newUsername) {
		throw new ApiError(400, "Username is same as current");
	}
	const alreadyInUse = await userModel.findOne({ username: newUsername });
	if (alreadyInUse) {
		throw new ApiError(400, "Username already exists");
	}
	if (user.usernameLastChangedAt != null) {
		const MS_IN_30_DAYS = 30 * 24 * 60 * 60 * 1000;
		const dbDate = new Date(user.usernameLastChangedAt);
		const canChange = Date.now() - dbDate.getTime() >= MS_IN_30_DAYS;

		if (!canChange) {
			throw new ApiError(400, "Username cannot be changed before 30 days");
		}
	}
	user.username = newUsername;
	user.usernameLastChangedAt = new Date();
	await user.save();
	return {
		user: toUsernameUpdateDTO(user),
	};
};

export const updateAvatar = async (publicId, imageURL, imagePublicId) => {
	const user = await userModel.findOneAndUpdate(
		{ publicId },
		{
			$set: {
				profilePic: {
					url: imageURL,
					publicId: imagePublicId,
				},
			},
		},
		{ returnDocument: "after", runValidators: true },
	);
	if (!user) {
		throw new ApiError(404, "User not found");
	}
	return {
		user: toAvatarUpdateDTO(user),
	};
};

export const getUserName = async (publicId) => {
	const user = await userModel.findOne({ publicId }).select("name");
	if (!user) {
		throw new ApiError(404, "User not found");
	}
	return {
		user: {
			name: user.name,
		},
	};
};

export const userDiscoveryQuery = (filter, order) =>
	userModel
		.find(filter)
		.select(
			"publicId username name profilePic bio education externalLinks skills wantToLearn developerType -_id",
		)
		.populate({
			path: "skills.skill wantToLearn.skill",
			select: "publicId name category icon -_id",
		})
		.sort({ ...order, _id: 1 })
		.collation({ locale: "en", strength: 2 })
		.lean();

export const listUsersBySearch = async (
	{ q, skills, developerType, mode = "collaboration", sort, page, limit },
	viewer,
) => {
	const context = await matchingContext(viewer, mode, sort);
	const filter = viewer ? { _id: { $ne: viewer._id } } : {};

	if (q) {
		const queryRegex = new RegExp(escapeRegex(q), "i");
		filter.$or = [{ username: queryRegex }, { name: queryRegex }];
	}

	if (developerType) {
		filter.developerType = developerType;
	}

	if (skills?.length) {
		const resolvedSkills = await resolveSkills(skills);
		filter.$and = resolvedSkills.map(({ skill, level }) => {
			const skillFilter = { skill };
			if (level !== "ANY") skillFilter.level = level;

			return {
				skills: {
					$elemMatch: skillFilter,
				},
			};
		});
	}

	const query = userDiscoveryQuery(filter, sortOptions[sort]);
	const { items, ...meta } = await searchPage({
		query,
		filter,
		page,
		limit,
		context,
		match: developerMatch,
		toDTO: toUserSearchDTO,
	});
	return { users: items, ...meta };
};
