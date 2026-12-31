import { Router } from "express";
import authenticateUser from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validation.middleware.js";
import {
	overview,
	projects,
	developers,
} from "../controllers/recommendation.controller.js";
import {
	overviewSchema,
	projectsSchema,
	developersSchema,
} from "../validations/recommendation.validation.js";

const router = Router();
router.use(authenticateUser);
router.get("/", validate(overviewSchema), overview);
router.get("/projects", validate(projectsSchema), projects);
router.get("/developers", validate(developersSchema), developers);
export default router;
