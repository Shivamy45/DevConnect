import mongoose from "mongoose";

const connectionSchema = new mongoose.Schema(
	{
		pairKey: { type: String, required: true },
		publicId: {
			type: String,
			required: true,
			unique: true,
		},
		sender: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			index: true,
			required: true,
		},
		receiver: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			index: true,
			required: true,
		},
		status: {
			type: String,
			enum: ["pending", "accepted", "rejected", "cancelled"],
			default: "pending",
		},
	},
	{ timestamps: true, optimisticConcurrency: true },
);

connectionSchema.pre("validate", function () {
	this.pairKey = [String(this.sender), String(this.receiver)].sort().join(":");
});

connectionSchema.index(
	{ pairKey: 1 },
	{ unique: true, partialFilterExpression: { pairKey: { $exists: true } } },
);

connectionSchema.index({ sender: 1, status: 1, createdAt: -1, _id: -1 });
connectionSchema.index({ receiver: 1, status: 1, createdAt: -1, _id: -1 });

export default mongoose.model("Connection", connectionSchema);
