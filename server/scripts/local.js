import { resolve } from "node:path";
import { randomBytes } from "node:crypto";
import { startReplica } from "./replica.js";
import { startServer } from "../server.js";

process.env.NODE_ENV = "development";
process.env.HOST = "127.0.0.1";
process.env.PORT ||= "5000";
process.env.ACCESS_SECRET_KEY = randomBytes(32).toString("hex");
process.env.REFRESH_SECRET_KEY = randomBytes(32).toString("hex");
const replica = await startReplica(resolve(".local-mongo"), 27119);
process.env.MONGO_URI = replica.uri;
await startServer(replica.stop);
