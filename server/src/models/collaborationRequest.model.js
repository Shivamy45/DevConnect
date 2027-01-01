import mongoose from "mongoose";

const collaborationRequestSchema = new mongoose.Schema(
	{
		openingId: String,
		candidateId: { type: mongoose.Schema.Types.ObjectId, required: true },
		publicId: {
			type: String,
			required: true,
			unique: true,
		},
		projectId: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "Project",
			required: true,
			index: true,
		},
		senderId: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
			index: true,
		},
		receiverId: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			required: true,
			index: true,
		},
		type: {
			type: String,
			enum: ["APPLICATION", "INVITATION"],
			required: true,
			index: true,
		},
		status: {
			type: String,
			enum: ["PENDING", "ACCEPTED", "REJECTED", "CANCELLED"],
			default: "PENDING",
			index: true,
		},
		message: {
			type: String,
			trim: true,
			maxlength: 500,
		},
	},
	{ timestamps: true, optimisticConcurrency: true },
);

collaborationRequestSchema.pre("validate", function () {
	this.candidateId = this.type === "APPLICATION" ? this.senderId : this.receiverId;
});

collaborationRequestSchema.index(
	{ projectId: 1, candidateId: 1 },
	{
		unique: true,
		partialFilterExpression: { status: "PENDING", candidateId: { $exists: true } },
	},
);

collaborationRequestSchema.index({ senderId: 1, status: 1, createdAt: -1, _id: -1 });
collaborationRequestSchema.index({ senderId: 1, type: 1, createdAt: -1, _id: -1 });
collaborationRequestSchema.index({ receiverId: 1, type: 1, createdAt: -1, _id: -1 });

export default mongoose.model("CollaborationRequest", collaborationRequestSchema);
