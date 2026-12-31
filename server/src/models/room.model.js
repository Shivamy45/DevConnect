import mongoose from "mongoose";
const { ObjectId } = mongoose.Schema.Types;
const schema = new mongoose.Schema(
	{
		publicId: { type: String, required: true, unique: true },
		kind: { type: String, enum: ["direct", "group"], required: true },
		pairKey: { type: String, unique: true, sparse: true },
		title: { type: String, maxlength: 64 },
		owner: { type: ObjectId, ref: "User", required: true },
		members: [
			{
				_id: false,
				userId: { type: ObjectId, ref: "User", required: true },
				readThrough: { type: Number, default: 0 },
			},
		],
		chatSequence: { type: Number, default: 0 },
		lastMessageAt: Date,
		ownerReadThrough: { type: Number, default: 0 },
	},
	{ timestamps: true, optimisticConcurrency: true },
);
schema.index({ owner: 1, lastMessageAt: -1 });
schema.index({ "members.userId": 1, lastMessageAt: -1 });
export default mongoose.model("Room", schema);
