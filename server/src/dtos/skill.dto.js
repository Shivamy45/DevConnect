export const toSkillDTO = (skill) => {
	if (!skill?.publicId) return null;

	return {
		publicId: skill.publicId,
		name: skill.name,
		category: skill.category,
		icon: toSkillIconDTO(skill.icon),
	};
};

export const toUserSkillDTO = (skillDetails) => {
	if (!skillDetails) return null;

	const skill = toSkillDTO(skillDetails.skill);
	if (!skill) return null;

	return {
		skill,
		level: skillDetails.level,
	};
};

const toSkillIconDTO = (icon) => {
	if (!icon) return null;

	return {
		publicId: icon.publicId ?? null,
		url: icon.url ?? null,
	};
};
