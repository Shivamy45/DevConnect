import { uploadLimit } from "../middlewares/http.middleware.js";
import { remove } from "../controllers/account.controller.js";
import { accountLimit } from "../middlewares/accountLimits.js";
import { deleteAccountSchema } from "../validations/auth.validation.js";
import { myProjects } from "../controllers/project.controller.js";
import { myProjectsSchema } from "../validations/project.validation.js";
import { Router } from "express";
import authenticateUser, { optionalUser } from "../middlewares/auth.middleware.js";

import {
	updateProfileSchema,
	updateUsernameSchema,
	searchUsersSchema,
} from "../validations/user.validation.js";

import {
	getProfileController,
	updateProfileController,
	updateUsernameController,
	getUserProfileController,
	updateAvatarController,
	generateAvatarController,
	searchUsersController,
} from "../controllers/user.controller.js";
import validate from "../middlewares/validation.middleware.js";
import validateAvatarUpload from "../middlewares/avatar.middleware.js";

const router = Router();

router.post("/search", optionalUser, validate(searchUsersSchema), searchUsersController);

router.delete(
	"/me",
	authenticateUser,
	accountLimit,
	validate(deleteAccountSchema),
	remove,
);
router.get("/me/projects", authenticateUser, validate(myProjectsSchema), myProjects);
router.get("/me", authenticateUser, getProfileController);

router.patch(
	"/me",
	authenticateUser,
	validate(updateProfileSchema),
	updateProfileController,
);
router.patch(
	"/me/avatar",
	authenticateUser,
	uploadLimit,
	validateAvatarUpload,
	updateAvatarController,
);

router.patch(
	"/me/avatar/default",
	authenticateUser,
	uploadLimit,
	generateAvatarController,
);

router.patch(
	"/me/username",
	authenticateUser,
	validate(updateUsernameSchema),
	updateUsernameController,
);

router.get("/:username", getUserProfileController);

export default router;
