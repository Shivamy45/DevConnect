import {
	accessSeconds,
	refreshSeconds,
	loginUser,
	logoutUser,
	refreshToken,
	registerUser,
} from "../services/auth.service.js";

const cookieOptions = {
	httpOnly: true,
	secure: process.env.NODE_ENV === "production",
	sameSite: "strict",
	path: "/",
};

const setSession = (res, tokens) => {
	res.cookie("token", tokens.accessToken, {
		...cookieOptions,
		maxAge: accessSeconds * 1000,
	});
	res.cookie("jwt", tokens.refreshToken, {
		...cookieOptions,
		maxAge: refreshSeconds * 1000,
	});
};

const device = (req) => req.get("user-agent")?.slice(0, 512);

export const loginController = async (req, res) => {
	const { email, password } = req.body;
	const { user, tokens } = await loginUser(email, password, device(req));
	setSession(res, tokens);
	res.json({ success: true, message: "User logged in", data: { user } });
};

export const registerController = async (req, res) => {
	const { user, tokens } = await registerUser(req.body, device(req));
	setSession(res, tokens);
	res.status(201).json({ success: true, message: "Account created", data: { user } });
};

export const refreshTokenController = async (req, res) => {
	const { tokens } = await refreshToken(req.cookies.jwt, device(req));
	setSession(res, tokens);
	res.json({ success: true, message: "Tokens generated", data: null });
};

export function clearSession(res) {
	res.clearCookie("token", cookieOptions);
	res.clearCookie("jwt", cookieOptions);
}

export const logoutController = async (req, res) => {
	await logoutUser(req.cookies.jwt, req.user?._id, req.sessionId);
	clearSession(res);
	res.json({ success: true, message: "User logged out", data: null });
};
