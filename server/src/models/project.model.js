import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
	{
		publicId: {
			type: String,
			required: true,
			unique: true,
		},
		title: {
			type: String,
			required: true,
			trim: true,
			min: 3,
			max: 40,
		},
		description: {
			type: String,
			trim: true,
			max: 500,
		},
		owner: {
			type: mongoose.Schema.Types.ObjectId,
			ref: "User",
			index: true,
			required: true,
		},
		visibility: {
			type: String,
			enum: ["PUBLIC", "PRIVATE", "UNLISTED"],
			index: true,
			default: "PUBLIC",
		},
		openings: [
			{
				_id: false,
				publicId: { type: String, required: true },
				title: { type: String, required: true },
				skills: [
					{
						_id: false,
						skill: { type: mongoose.Schema.Types.ObjectId, ref: "Skill", required: true },
						level: {
							type: String,
							enum: ["BEGINNER", "INTERMEDIATE", "ADVANCED"],
							required: true,
						},
						weight: { type: Number, min: 1, max: 5, default: 1 },
					},
				],
			},
		],
		requiredSkills: [
			{
				type: mongoose.Schema.Types.ObjectId,
				ref: "Skill",
			},
		],
		externalLinks: [
			{
				name: {
					type: String,
					trim: true,
				},

				url: {
					type: String,
					trim: true,
				},
			},
		],
		coverImage: {
			publicId: String,
			url: String,
		},
		status: {
			type: String,
			enum: ["OPEN", "IN_PROGRESS", "COMPLETED"],
			default: "OPEN",
			index: true,
		},
		maxMembers: {
			type: Number,
			default: 5,
			min: 1,
		},
		repository: { type: mongoose.Schema.Types.Mixed, select: false },
		board: { type: mongoose.Schema.Types.Mixed, select: false },
		chatSequence: { type: Number, default: 0 },
		lastMessageAt: Date,
		ownerReadThrough: { type: Number, default: 0 },
		members: [
			{
				userId: {
					type: mongoose.Schema.Types.ObjectId,
					ref: "User",
					required: true,
				},
				openingId: String,
				readThrough: { type: Number, default: 0 },
				joinedAt: {
					type: Date,
					default: Date.now,
				},
			},
		],
	},
	{ timestamps: true, optimisticConcurrency: true },
);

projectSchema.methods.unassign = function (publicId) {
	if (!this.board) return;
	for (const task of this.board.tasks) if (task.assignee === publicId) task.assignee = "";
	this.board.revision++;
	this.markModified("board");
};
projectSchema.index({ visibility: 1, status: 1, requiredSkills: 1 });
projectSchema.index({ visibility: 1, status: 1, "openings.skills.skill": 1 });
projectSchema.index({ "members.userId": 1, updatedAt: -1 });
export default mongoose.model("Project", projectSchema);
