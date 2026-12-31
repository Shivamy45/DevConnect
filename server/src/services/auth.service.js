import { createHash } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { nanoid } from "nanoid";
import userModel from "../models/user.model.js";
import { generateDefaultAvatar, uploadAvatar, deleteAvatar } from "./avatar.service.js";
import { toMeUserDTO } from "../dtos/user.dto.js";
import ApiError from "../utils/ApiError.js";

const currentUserPopulate = "skills.skill wantToLearn.skill";

const fallbackHash = bcrypt.hash(nanoid(), 10);
export const loginUser = async (email, password, deviceInfo) => {
	const user = await userModel.findOne({ email }).select("+password");

	const match = await bcrypt.compare(password, user?.password ?? (await fallbackHash));
	if (!user || !match) throw new ApiError(401, "Email or Password is incorrect");
	await user.updateOne({
		$pull: { refreshTokens: { expiresAt: { $lt: new Date() } } },
	});
	const tokens = await generateTokens(user, deviceInfo);
	await user.populate(currentUserPopulate);
	return {
		user: toMeUserDTO(user),
		tokens,
	};
};

export const registerUser = async (userDetails, deviceInfo) => {
	const { email, password, name, socials, education, developerType } = userDetails;

	const found = await userModel.findOne({ email });
	if (found) throw new ApiError(409, "User already registered");

	const hashPass = await bcrypt.hash(password, 10);

	const baseUsername = name.toLowerCase().replace(/\s/g, "").padEnd(3, "_").slice(0, 20);
	let uniqueUsername = await userModel.findOne({ username: baseUsername });
	let username = baseUsername;
	while (uniqueUsername) {
		username = baseUsername.slice(0, 15) + nanoid(5).toLowerCase();
		uniqueUsername = await userModel.findOne({ username });
	}

	const publicId = "USR_" + nanoid(12);
	const { tokens, session } = issueSession(publicId, deviceInfo);
	const user = new userModel({
		publicId,
		username,
		email,
		password: hashPass,
		name,
		socials,
		education,
		developerType,
		refreshTokens: [session],
	});

	try {
		const avatar = await uploadAvatar(publicId, generateDefaultAvatar(name), true);
		user.profilePic = avatar.profilePic;
	} catch {
		throw new ApiError(503, "Uploading avatar failed");
	}

	try {
		await user.save();
	} catch (error) {
		await deleteAvatar(user.profilePic.publicId).catch(() =>
			console.error("Registration avatar cleanup failed"),
		);
		throw error;
	}

	await user.populate(currentUserPopulate);
	return {
		user: toMeUserDTO(user),
		tokens,
	};
};

export const accessSeconds = 15 * 60;
export const refreshSeconds = 30 * 24 * 60 * 60;

export const digest = (token) => createHash("sha256").update(token).digest("hex");

const issueSession = (publicId, deviceInfo, sid = "SES_" + nanoid(12)) => {
	const accessToken = jwt.sign({ sub: publicId, sid }, process.env.ACCESS_SECRET_KEY, {
		expiresIn: accessSeconds,
	});
	const refreshToken = jwt.sign({ sub: publicId, sid }, process.env.REFRESH_SECRET_KEY, {
		expiresIn: refreshSeconds,
		jwtid: nanoid(),
	});
	return {
		tokens: { accessToken, refreshToken },
		session: {
			publicId: sid,
			tokenHash: digest(refreshToken),
			expiresAt: new Date(jwt.decode(refreshToken).exp * 1000),
			deviceInfo: deviceInfo || "Unknown",
		},
	};
};

const generateTokens = async (user, deviceInfo) => {
	const { tokens, session } = issueSession(user.publicId, deviceInfo);
	const result = await userModel.updateOne(
		{ _id: user._id, password: user.password },
		{ $push: { refreshTokens: { $each: [session], $slice: -20 } } },
	);
	if (!result.matchedCount) throw new ApiError(401, "Sign in again");
	return tokens;
};

export const refreshToken = async (token, deviceInfo) => {
	if (!token) throw new ApiError(401, "No refresh token found");
	const { sub, sid } = jwt.verify(token, process.env.REFRESH_SECRET_KEY, {
		algorithms: ["HS256"],
	});
	if (!sid) throw new ApiError(401, "Sign in again");
	const { tokens, session } = issueSession(sub, deviceInfo, sid);
	const result = await userModel.updateOne(
		{
			publicId: sub,
			refreshTokens: {
				$elemMatch: {
					publicId: sid,
					tokenHash: digest(token),
					expiresAt: { $gt: new Date() },
				},
			},
		},
		{
			$set: {
				"refreshTokens.$.tokenHash": session.tokenHash,
				"refreshTokens.$.expiresAt": session.expiresAt,
				"refreshTokens.$.deviceInfo": session.deviceInfo,
			},
		},
		{ runValidators: true },
	);
	if (!result.matchedCount) throw new ApiError(401, "Unauthorized");
	return { tokens };
};

export const logoutUser = async (token, userId, sid) => {
	if (userId && sid) {
		await userModel.updateOne(
			{ _id: userId },
			{ $pull: { refreshTokens: { publicId: sid } } },
		);
		return;
	}
	if (!token) return;
	const tokenHash = digest(token);
	await userModel.updateOne(
		{ "refreshTokens.tokenHash": tokenHash },
		{ $pull: { refreshTokens: { tokenHash } } },
	);
};
