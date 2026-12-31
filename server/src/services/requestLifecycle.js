import { removeAlerts } from "./notification.service.js";
import Request from "../models/collaborationRequest.model.js";
import { freeGeneralSeats } from "./openings.service.js";

export const cancelClosedRequests = async (project) => {
	const filter = { projectId: project._id, status: "PENDING" };
	if (project.status === "OPEN") {
		const filled = new Set(project.members.map((m) => m.openingId));
		const available = project.openings
			.map((o) => o.publicId)
			.filter((id) => !filled.has(id));
		if (freeGeneralSeats(project) > 0) available.push(null);
		filter.openingId = { $nin: available };
	}
	const ids = await Request.distinct("publicId", filter);
	if (!ids.length) return;
	await removeAlerts({ requestPublicId: { $in: ids } });
	await Request.updateMany(filter, { $set: { status: "CANCELLED" }, $inc: { __v: 1 } });
};
