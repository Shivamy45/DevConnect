import upload from "../config/multer.js";
import sharp from "sharp";
import ApiError from "../utils/ApiError.js";

const formats = {
	"image/jpeg": "jpeg",
	"image/jpg": "jpeg",
	"image/png": "png",
	"image/webp": "webp",
};
const parse = upload.single("avatar");

export default async function validateAvatarUpload(req, res, next) {
	await new Promise((resolve, reject) =>
		parse(req, res, (error) => (error ? reject(error) : resolve())),
	);
	if (!req.file) throw new ApiError(400, "Please upload an image");
	try {
		const image = sharp(req.file.buffer, {
			limitInputPixels: 16000000,
			failOn: "warning",
		});
		const meta = await image.metadata();
		if (meta.format !== formats[req.file.mimetype] || meta.pages > 1) throw new Error();
		req.file.buffer = await image
			.rotate()
			.resize(500, 500, { fit: "inside", withoutEnlargement: true })
			.webp({ quality: 85 })
			.toBuffer();
	} catch {
		throw new ApiError(
			400,
			"Use a valid still JPEG, PNG or WebP image up to 16 megapixels",
		);
	}
	next();
}
