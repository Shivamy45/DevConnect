import { Router } from "express";
import { listSessions, revokeSessions } from "../controllers/account.controller.js";
import authenticateUser from "../middlewares/auth.middleware.js";
import validate from "../middlewares/validation.middleware.js";
import { sessionSchema } from "../validations/auth.validation.js";

const router = Router();
router.use(authenticateUser);
router.get("/", listSessions);
router.delete("/", revokeSessions);
router.delete("/:publicId", validate(sessionSchema), revokeSessions);
export default router;
