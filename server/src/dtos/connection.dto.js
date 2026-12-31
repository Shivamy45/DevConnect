import { toUserSummaryDTO } from "./user.dto.js";

export const toConnectionDTO = (connection) => {
	if (!connection?.publicId) return null;

	return {
		publicId: connection.publicId,
		sender: toUserSummaryDTO(connection.sender),
		receiver: toUserSummaryDTO(connection.receiver),
		status: connection.status,
		createdAt: connection.createdAt,
		updatedAt: connection.updatedAt,
	};
};

export const toConnectionStatusDTO = (connection) => ({
	publicId: connection.publicId,
	status: connection.status,
});
