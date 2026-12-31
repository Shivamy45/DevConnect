import { catalog } from "../services/catalog.js";
import Skill from "../models/skill.model.js";
import authenticateUser from "../middlewares/auth.middleware.js";
import { Router } from "express";
import {
	createSkillController,
	listSkillsBySearchController,
} from "../controllers/skill.controller.js";
import validate from "../middlewares/validation.middleware.js";
import { createSkillSchema, searchSkillsSchema } from "../validations/skill.validation.js";

const router = Router();

router.get("/", async (req, res) => {
	const skills = await Skill.find({ name: { $in: [...catalog] } })
		.select("name publicId -_id")
		.sort({ name: 1 })
		.lean();
	res.json({ success: true, data: { skills } });
});
router.post("/", authenticateUser, validate(createSkillSchema), createSkillController);
router.get("/search", validate(searchSkillsSchema), listSkillsBySearchController);

export default router;
