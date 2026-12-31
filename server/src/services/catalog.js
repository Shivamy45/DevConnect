import Skill from "../models/skill.model.js";
import { nanoid } from "nanoid";
export const catalog = new Set(
	`React|React Native|Vue|Angular|Svelte|Next.js|Nuxt|HTML|CSS|JavaScript|TypeScript|Node|Node.js|Express|Python|FastAPI|Flask|Django|Go|Rust|Kotlin|Swift|Java|Spring Boot|C|C++|C#|.NET|Ruby|Rails|PHP|Laravel|Dart|Flutter|Android|iOS|SQL|SQLite|MySQL|PostgreSQL|MongoDB|Redis|Supabase|Firebase|GraphQL|REST|WebSocket|Socket.io|Git|GitHub Actions|Docker|Kubernetes|Linux|AWS|Azure|Google Cloud|Terraform|Tailwind CSS|Figma|UI design|UX design|Accessibility|Three.js|D3.js|Phaser|Unity|Godot|CLI|Jest|Vitest|Playwright|Cypress|Testing|Machine learning|PyTorch|TensorFlow|Pandas|Data science|DevOps|WebRTC|Elixir|Scala|R|Bash|Vite|Redux|Prisma|PostGIS|OpenGL|WebGL|Blender`
		.toLowerCase()
		.split("|"),
);
export async function ensureCatalog() {
	await Skill.bulkWrite(
		[...catalog].map((name) => ({
			updateOne: {
				filter: { name },
				update: {
					$setOnInsert: { name, publicId: "SKL_" + nanoid(12), category: "GENERAL" },
				},
				upsert: true,
				timestamps: false,
			},
		})),
	);
}
