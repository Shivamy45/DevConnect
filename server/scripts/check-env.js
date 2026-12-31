import "dotenv/config";
import { configurationProblems } from "../src/config/environment.js";
const problems = configurationProblems({ ...process.env, NODE_ENV: "production" });
if (process.env.NODE_ENV !== "production") problems.push("NODE_ENV");
if (!process.env.CLAMAV_SOCKET)
	console.warn("CLAMAV_SOCKET missing. Production chat attachments will return 503.");
if (problems.length) {
	console.error("Invalid or missing production settings: " + problems.join(", "));
	process.exitCode = 1;
} else
	console.log(
		"Production configuration format passed. External connections were not tested.",
	);
