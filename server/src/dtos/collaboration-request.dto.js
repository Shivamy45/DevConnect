import { toProjectSummaryDTO } from "./project.dto.js";
import { toUserSummaryDTO } from "./user.dto.js";

export const toCollaborationRequestDTO = (request) => {
	if (!request?.publicId) return null;

	return {
		publicId: request.publicId,
		project: toProjectSummaryDTO(request.projectId ?? request.project),
		sender: toUserSummaryDTO(request.senderId ?? request.sender),
		receiver: toUserSummaryDTO(request.receiverId ?? request.receiver),
		type: request.type,
		openingId: request.openingId ?? null,
		openingTitle:
			request.projectId?.openings?.find((o) => o.publicId === request.openingId)?.title ??
			null,
		status: request.status,
		message: request.message ?? null,
		createdAt: request.createdAt,
		updatedAt: request.updatedAt,
	};
};
