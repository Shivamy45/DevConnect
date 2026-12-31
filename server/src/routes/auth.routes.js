import {
	change,
	forgot,
	reset,
	revokeSessions,
} from "../controllers/account.controller.js";
import { getProfileController } from "../controllers/user.controller.js";
import authenticateUser, { optionalUser } from "../middlewares/auth.middleware.js";
import { loginLimit, signupLimit, sessionLimit } from "../middlewares/http.middleware.js";
import { accountLimit } from "../middlewares/accountLimits.js";
import {
	changeSchema,
	forgotSchema,
	resetSchema,
} from "../validations/auth.validation.js";
import { Router } from "express";
import {
	loginController,
	logoutController,
	refreshTokenController,
	registerController,
} from "../controllers/auth.controller.js";
import validate from "../middlewares/validation.middleware.js";
import { loginSchema, registerSchema } from "../validations/auth.validation.js";

const router = Router();

router.post("/login", loginLimit, validate(loginSchema), loginController);
router.post("/register", signupLimit, validate(registerSchema), registerController);
router.post("/refreshToken", sessionLimit, refreshTokenController);
router.post("/logout", optionalUser, logoutController);

router.get("/me", authenticateUser, getProfileController);
router.post("/refresh", sessionLimit, refreshTokenController);
router.post("/logout-all", authenticateUser, revokeSessions);
router.post("/forgot-password", accountLimit, validate(forgotSchema), forgot);
router.post("/reset-password", accountLimit, validate(resetSchema), reset);
router.patch("/password", authenticateUser, accountLimit, validate(changeSchema), change);
export default router;
