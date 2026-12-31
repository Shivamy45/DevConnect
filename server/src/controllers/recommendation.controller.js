import {
	recommendOverview,
	recommendProjects,
	recommendDevelopers,
} from "../services/recommendation.service.js";

const respond = (service) => async (req, res) => {
	res.set("Cache-Control", "private, no-store");
	const data = await service(req.user, req.validatedQuery);
	res.json({ success: true, data });
};

export const overview = respond(recommendOverview);
export const projects = respond(recommendProjects);
export const developers = respond(recommendDevelopers);
