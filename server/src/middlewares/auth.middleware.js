import userModel from "../models/user.model.js";
import jwt from "jsonwebtoken";
import ApiError from "../utils/ApiError.js";

export async function resolveSession(token) {
	if (!token) return null;

	let payload;
	try {
		payload = jwt.verify(token, process.env.ACCESS_SECRET_KEY, { algorithms: ["HS256"] });
	} catch (error) {
		if (error instanceof jwt.JsonWebTokenError) return null;
		throw error;
	}
	if (!payload.sid) return null;
	const user = await userModel
		.findOne({
			publicId: payload.sub,
			refreshTokens: {
				$elemMatch: { publicId: payload.sid, expiresAt: { $gt: new Date() } },
			},
		})
		.select("_id publicId username");
	return user ? { user, sessionId: payload.sid, expiresAt: payload.exp * 1000 } : null;
}

export const optionalUser = async (req, res, next) => {
	const session = await resolveSession(req.cookies.token);
	if (session) {
		req.user = session.user;
		req.sessionId = session.sessionId;
	}
	next();
};

const authenticateUser = (req, res, next) =>
	optionalUser(req, res, () =>
		req.user ? next() : next(new ApiError(401, "Unauthorized")),
	);

export default authenticateUser;
