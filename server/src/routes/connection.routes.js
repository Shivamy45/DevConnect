import Connection from "../models/connection.model.js";
import User from "../models/user.model.js";
import { pairFilter } from "../services/rooms.js";
import { Router } from "express";
import {
	createConnectionRequestController,
	deleteConnectionController,
	listConnectionsController,
	listIncomingConnectionRequestsController,
	listOutgoingConnectionRequestsController,
	updateConnectionRequestAcceptedController,
	updateConnectionRequestCancelledController,
	updateConnectionRequestRejectedController,
} from "../controllers/connection.controller.js";
import validate from "../middlewares/validation.middleware.js";
import authenticateUser from "../middlewares/auth.middleware.js";
import { publicIdParamSchema } from "../validations/common.validation.js";

const router = Router();

router.use(authenticateUser);

router.get("/", listConnectionsController);
router.get(
	"/status/:publicId",
	validate(publicIdParamSchema("USR_", "user")),
	async (req, res) => {
		const person = await User.findOne({ publicId: req.params.publicId }).select("_id");
		const connection =
			person && (await Connection.findOne(pairFilter(req.user._id, person._id)));
		res.json({
			success: true,
			data: {
				connection: connection
					? {
							publicId: connection.publicId,
							status: connection.status,
							outgoing: connection.sender.equals(req.user._id),
						}
					: null,
			},
		});
	},
);

router.post(
	"/request/:publicId",
	validate(publicIdParamSchema("USR_", "user")),
	createConnectionRequestController,
);

router.patch(
	"/:publicId/accept",
	validate(publicIdParamSchema("CON_", "connection")),
	updateConnectionRequestAcceptedController,
);
router.patch(
	"/:publicId/reject",
	validate(publicIdParamSchema("CON_", "connection")),
	updateConnectionRequestRejectedController,
);
router.patch(
	"/:publicId/cancel",
	validate(publicIdParamSchema("CON_", "connection")),
	updateConnectionRequestCancelledController,
);

router.delete(
	"/:publicId",
	validate(publicIdParamSchema("CON_", "connection")),
	deleteConnectionController,
);

router.get("/incoming", listIncomingConnectionRequestsController);
router.get("/outgoing", listOutgoingConnectionRequestsController);

export default router;
