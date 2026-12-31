import mongoose from "mongoose";
import { AsyncLocalStorage } from "node:async_hooks";
import ApiError from "../utils/ApiError.js";

mongoose.set("transactionAsyncLocalStorage", true);
const callbacks = new AsyncLocalStorage();

export function afterCommit(callback) {
	const queue = callbacks.getStore();
	if (!queue) throw new Error("Expected an active transaction");
	queue.push(callback);
}

export const transactional =
	(operation) =>
	async (...args) => {
		let committed;
		try {
			committed = await mongoose.connection.transaction(async () => {
				// MongoDB may retry the operation. Only the successful attempt may publish events.
				const queue = [];
				const result = await callbacks.run(queue, () => operation(...args));
				return { result, queue };
			});
		} catch (error) {
			if (error.code === 20)
				throw new ApiError(503, "Updates require a MongoDB replica set");
			throw error;
		}
		for (const callback of committed.queue) {
			try {
				await callback();
			} catch (error) {
				console.error("Post-commit delivery failed", error.name);
			}
		}
		return committed.result;
	};
