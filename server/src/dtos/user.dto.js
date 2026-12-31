import { toUserSkillDTO } from "./skill.dto.js";

export const toPublicUserDTO = (user) => {
	if (!user?.publicId) return null;

	return {
		publicId: user.publicId,
		username: user.username,
		name: user.name,
		profilePic: toProfilePicDTO(user.profilePic),
		bio: user.bio,
		education: toEducationDTO(user.education),
		externalLinks: toExternalLinksDTO(user.externalLinks),
		skills: toUserSkillsDTO(user.skills),
		wantToLearn: toUserSkillsDTO(user.wantToLearn),
		developerType: user.developerType,
	};
};

export const toMeUserDTO = (user) => {
	if (!user?.publicId) return null;

	return {
		publicId: user.publicId,
		username: user.username,
		name: user.name,
		email: user.email,
		profilePic: toProfilePicDTO(user.profilePic),
		bio: user.bio,
		education: toEducationDTO(user.education),
		externalLinks: toExternalLinksDTO(user.externalLinks),
		skills: toUserSkillsDTO(user.skills),
		wantToLearn: toUserSkillsDTO(user.wantToLearn),
		developerType: user.developerType,
	};
};

export const toUserSummaryDTO = (user) => {
	if (!user?.publicId) return null;

	return {
		publicId: user.publicId,
		username: user.username,
		name: user.name,
		profilePic: toProfilePicDTO(user.profilePic),
		developerType: user.developerType,
	};
};

export const toUserSearchDTO = (user) => toPublicUserDTO(user);

export const toUsernameUpdateDTO = (user) => ({
	username: user.username,
	usernameLastChangedAt: user.usernameLastChangedAt,
});

export const toAvatarUpdateDTO = (user) => ({
	profilePic: toProfilePicDTO(user.profilePic),
});

const toProfilePicDTO = (profilePic) => {
	if (!profilePic) {
		return {
			publicId: "",
			url: "",
		};
	}

	return {
		publicId: profilePic.publicId ?? "",
		url: profilePic.url ?? "",
	};
};

const toEducationDTO = (education) => {
	if (!education) return null;

	return {
		college: education.college,
		fieldOfStudy: education.fieldOfStudy,
		graduationYear: education.graduationYear,
	};
};

const toExternalLinksDTO = (links) => {
	if (!Array.isArray(links)) return [];

	return links.map((link) => ({
		name: link.name,
		url: link.url,
	}));
};

const toUserSkillsDTO = (skills) => {
	if (!Array.isArray(skills)) return [];

	return skills.map(toUserSkillDTO).filter(Boolean);
};
