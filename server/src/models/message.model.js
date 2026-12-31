import mongoose from "mongoose";
const { ObjectId } = mongoose.Schema.Types;

const messageSchema = new mongoose.Schema(
	{
		publicId: { type: String, required: true, unique: true },
		project: { type: ObjectId, ref: "Project", required: true },
		sequence: { type: Number, required: true },
		sender: { type: ObjectId, ref: "User", required: true },
		clientMessageId: String,
		content: { type: String, maxlength: 4000 },
		links: [String],
		attachment: {
			name: String,
			size: Number,
			bytes: { type: Buffer, select: false },
		},
	},
	{ timestamps: true },
);

messageSchema.index({ sender: 1 });
messageSchema.index({ project: 1, sequence: 1 }, { unique: true });
messageSchema.index(
	{ project: 1, sender: 1, clientMessageId: 1 },
	{
		unique: true,
		partialFilterExpression: { clientMessageId: { $exists: true } },
	},
);
export default mongoose.model("Message", messageSchema);
