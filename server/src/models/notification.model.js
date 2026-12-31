import mongoose from "mongoose";

export const titles = {
	CONNECTION_REQUEST: "New connection request",
	CONNECTION_ACCEPTED: "Connection accepted",
	CONNECTION_REJECTED: "Connection request declined",
	APPLICATION_RECEIVED: "New project application",
	APPLICATION_ACCEPTED: "Application accepted",
	APPLICATION_REJECTED: "Application declined",
	INVITATION_RECEIVED: "Project invitation",
	INVITATION_ACCEPTED: "Invitation accepted",
	INVITATION_REJECTED: "Invitation declined",
	MEMBER_JOINED: "New teammate",
	MEMBER_LEFT: "Teammate left",
	MEMBER_REMOVED: "Removed from project",
	PROJECT_COMPLETED: "Project completed",
	MESSAGE: "New project message",
	CHAT_MESSAGE: "New message",
	GROUP_ADDED: "Added you to a group",
};

const schema = new mongoose.Schema(
	{
		publicId: { type: String, unique: true, required: true },
		recipient: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
		actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
		type: { type: String, enum: Object.keys(titles), required: true },
		projectPublicId: String,
		projectTitle: String,
		conversationPublicId: String,
		conversationTitle: String,
		connectionPublicId: String,
		requestPublicId: String,
		messagePublicId: String,
		sequence: Number,
		readAt: { type: Date, default: null },
	},
	{ timestamps: true },
);
schema.index({ recipient: 1, createdAt: -1, _id: -1 });
schema.index({ recipient: 1, readAt: 1, createdAt: -1, _id: -1 });
schema.index({ conversationPublicId: 1, recipient: 1, type: 1, sequence: 1 });
schema.index({ projectPublicId: 1, recipient: 1, type: 1, sequence: 1 });
schema.index({ requestPublicId: 1 }, { sparse: true });
schema.index({ connectionPublicId: 1 }, { sparse: true });
export default mongoose.model("Notification", schema);
