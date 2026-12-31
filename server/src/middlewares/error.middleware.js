import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { ZodError } from "zod";
import ApiError from "../utils/ApiError.js";
import multer from "multer";

const formatZodErrors = (error) =>
	error.issues.map((issue) => ({
		path: issue.path.join("."),
		message: issue.message,
	}));

const formatMongooseValidationErrors = (error) =>
	Object.values(error.errors).map((issue) => ({
		path: issue.path,
		message: issue.message,
	}));

const formatDuplicateKeyErrors = (error) =>
	Object.keys(error.keyValue || {}).map((field) => ({
		path: field,
		message: `${field} already exists`,
	}));

const buildErrorResponse = (err) => {
	if (err instanceof URIError && err.status === 400)
		return { statusCode: 400, message: "Invalid request path" };
	if (
		[
			"Unexpected end of form",
			"Malformed part header",
			"Multipart: Boundary not found",
		].includes(err.message)
	)
		return { statusCode: 400, message: "Malformed upload" };
	if (err.type === "entity.too.large" || err.type === "parameters.too.many")
		return { statusCode: 413, message: "Request too large" };
	if (err.type === "entity.parse.failed" || err.type === "request.aborted")
		return { statusCode: 400, message: "Invalid request body" };
	if (err.status === 415)
		return { statusCode: 415, message: "Unsupported request encoding" };
	if (
		err.code === 50 ||
		[
			"MongoServerSelectionError",
			"MongoNetworkError",
			"MongoNetworkTimeoutError",
			"MongoWaitQueueTimeoutError",
		].includes(err.name)
	)
		return { statusCode: 503, message: "Service temporarily unavailable" };
	if (err instanceof ApiError) {
		return {
			statusCode: err.statusCode,
			message: err.message,
		};
	}

	if (
		err instanceof mongoose.Error.VersionError ||
		err instanceof mongoose.Error.DocumentNotFoundError
	) {
		return { statusCode: 409, message: "Record changed. Reload and try again." };
	}

	if (err instanceof mongoose.Error.ValidationError) {
		return {
			statusCode: 400,
			message: "Validation failed",
			errors: formatMongooseValidationErrors(err),
		};
	}

	if (err instanceof mongoose.Error.CastError) {
		return {
			statusCode: 400,
			message: `Invalid ${err.path}`,
			errors: [
				{
					path: err.path,
					message: `${err.value} is not a valid ${err.kind}`,
				},
			],
		};
	}

	if (err?.code === 11000) {
		return {
			statusCode: 409,
			message: "Duplicate field value",
			errors: formatDuplicateKeyErrors(err),
		};
	}

	if (err instanceof jwt.TokenExpiredError) {
		return {
			statusCode: 401,
			message: "Token expired",
		};
	}

	if (err instanceof jwt.JsonWebTokenError) {
		return {
			statusCode: 401,
			message: "Invalid token",
		};
	}

	if (err instanceof ZodError) {
		return {
			statusCode: 400,
			message: "Validation failed",
			errors: formatZodErrors(err),
		};
	}

	if (err instanceof multer.MulterError) {
		if (err.code === "LIMIT_FILE_SIZE") {
			return {
				statusCode: 413,
				message: "File size must not exceed 2 MiB",
			};
		}

		return { statusCode: 400, message: `Upload error: ${err.message}` };
	}

	return {
		statusCode: 500,
		message: "Internal Server Error",
	};
};

export const errorMiddleware = (err, req, res, next) => {
	if (res.headersSent) return next(err);

	const { statusCode, message, errors } = buildErrorResponse(err);
	const response = {
		success: false,
		message,
	};

	if (
		errors?.length &&
		(err instanceof ZodError || process.env.NODE_ENV === "development")
	)
		response.errors = errors;
	if (statusCode >= 500 && process.env.NODE_ENV !== "test")
		console.error(
			JSON.stringify({
				event: "request_failed",
				requestId: req.id,
				status: statusCode,
				kind: err.name,
			}),
		);
	if (process.env.NODE_ENV === "development") response.stack = err?.stack;

	return res.status(statusCode).json(response);
};
