// Only installed by the loopback demo. No GitHub requests or real credentials.
import { createHash } from "node:crypto";
const accounts = new Map();
const repos = new Map();
export const githubDemo = {
	profile(user) {
		const id = parseInt(
			createHash("sha256").update(user.publicId).digest("hex").slice(0, 10),
			16,
		);
		const account = { id, login: "sample-" + user.username.slice(0, 24) };
		const rows = ["orbit-docs", "editor-tests", "markdown-tools"].map((name, index) => ({
			id: id * 4 + index,
			owner: account,
			name,
			private: false,
			language: ["TypeScript", "JavaScript", "Rust"][index],
			default_branch: "main",
		}));
		accounts.set(account.login, rows);
		for (const row of rows) repos.set(row.id, row);
		return account;
	},
	async read(path) {
		const [, kind, key, name, action] = path.split("/");
		if (kind === "users") return accounts.get(key) || [];
		if (kind === "repositories") return repos.get(Number(key)) || {};
		const row = accounts.get(key).find((r) => r.name === name);
		const date = (n) => new Date(Date.now() - n * 86400000).toISOString();
		if (action.startsWith("commits"))
			return [
				"Keep the preview aligned while scrolling",
				"Restore the cursor after a paste",
				"Cover nested lists in editor tests",
				"Fix focus after closing the toolbar",
				"Handle empty Markdown blocks",
			].map((message, i) => ({
				sha: createHash("sha256")
					.update(name + i)
					.digest("hex")
					.slice(0, 40),
				author: row.owner,
				commit: { message, author: { date: date(i * 3) } },
			}));
		return ["Improve keyboard navigation", "Add a split preview on desktop"].map(
			(title, i) => ({
				number: 18 - i,
				state: i ? "closed" : "open",
				created_at: date(1 + 5 * i),
				merged_at: i ? date(4) : null,
				title,
				user: row.owner,
			}),
		);
	},
};
