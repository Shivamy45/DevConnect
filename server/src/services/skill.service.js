import { catalog } from "./catalog.js";
import { nanoid } from "nanoid";
import skillModel from "../models/skill.model.js";
import ApiError from "../utils/ApiError.js";
import { toSkillDTO } from "../dtos/skill.dto.js";

export const normalizeSkillName = (name) => name.trim().toLowerCase();

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const listSkillsBySearch = async (query) => {
	const searchText = query.trim();

	const skills = await skillModel
		.find({
			name: {
				$regex: escapeRegex(searchText),
				$options: "i",
			},
		})
		.select("publicId name category icon -_id")
		.sort({ name: 1 })
		.collation({ locale: "en", strength: 2 })
		.limit(10)
		.lean();

	return {
		skills: skills.map(toSkillDTO),
	};
};

export const createSkill = async (skillName) => {
	const normalizedSkillName = normalizeSkillName(skillName);

	if (!catalog.has(normalizedSkillName))
		throw new ApiError(400, "Choose a skill from the catalog");

	const existingSkill = await skillModel
		.findOne({ name: normalizedSkillName })
		.collation({ locale: "en", strength: 2 });

	if (existingSkill) {
		return {
			skill: toSkillDTO(existingSkill),
			created: false,
		};
	}

	try {
		const skill = await skillModel.create({
			publicId: "SKL_" + nanoid(12),
			name: normalizedSkillName,
			category: "GENERAL",
		});

		return {
			skill: toSkillDTO(skill),
			created: true,
		};
	} catch (error) {
		if (error?.code !== 11000) throw error;

		const skill = await skillModel
			.findOne({ name: normalizedSkillName })
			.collation({ locale: "en", strength: 2 });

		if (skill) {
			return {
				skill: toSkillDTO(skill),
				created: false,
			};
		}

		throw error;
	}
};

export const resolveSkills = async (skills = []) => {
	if (!skills.length) return [];
	const ids = skills.map((item) => (typeof item === "string" ? item : item.skill));
	const rows = await skillModel
		.find({ publicId: { $in: ids } })
		.select("publicId")
		.lean();
	const byId = new Map(rows.map((row) => [row.publicId, row._id]));
	return skills.map((item, index) => {
		const skill = byId.get(ids[index]);
		if (!skill) throw new ApiError(400, "Skill not found");
		return typeof item === "string" ? skill : { ...item, skill };
	});
};
