import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { GitBranch, RefreshCw } from "lucide-react";
import { api, useData } from "../services/api";
import { useApp } from "../context/app";
import { Feedback } from "./Common";
import Confirm from "./Confirm";
import { Events } from "./GitHubEvents";

function PendingButton({ action, children, className = "" }) {
	const [error, fail] = useState("");
	const [busy, wait] = useState(false);
	return (
		<>
			<button
				className={className}
				disabled={busy}
				onClick={async () => {
					wait(true);
					fail("");
					try {
						await action();
					} catch (e) {
						fail(e.message);
					} finally {
						wait(false);
					}
				}}
			>
				{busy ? "Working…" : children}
			</button>
			{error && <p role="alert">{error}</p>}
		</>
	);
}
export function GitHubSettings() {
	const [version, update] = useState(0);
	const { search } = useLocation();
	const go = useNavigate();
	const once = useRef(false);
	const [status, set] = useState(() => {
		const query = new URLSearchParams(search);
		if (query.has("error"))
			return { error: "Authorization cancelled. Your account was not changed." };
		return query.has("code") ? { busy: true } : null;
	});
	const result = useData("/github", null, version);
	const params = new URLSearchParams(search);
	const project = params.get("project") || sessionStorage.getItem("gh-project");
	const back = /^PRJ_[\w-]{12}$/.test(project || "")
		? "/projects/" + project + "/board?view=repository"
		: null;
	useEffect(() => {
		const query = new URLSearchParams(search);
		if (once.current || !(query.has("code") || query.has("error"))) return;
		once.current = true;
		go("/settings/github", { replace: true });
		if (query.has("error")) return;
		api("/github/callback", "POST", {
			code: query.get("code"),
			state: query.get("state"),
		}).then(
			() => {
				update((v) => v + 1);
				set(null);
			},
			(e) => set({ error: e.message }),
		);
	}, [search, go]);
	if (!result.data || status?.busy)
		return <Feedback {...result} loading={result.loading || status?.busy} kind="rows" />;
	const { profile, count, demo, enabled } = result.data;
	return (
		<section className="github stack">
			<h2 className="row">
				<GitBranch />
				{profile ? "@" + profile.login : "Connect your GitHub account"}
			</h2>
			{status?.error && <p role="alert">{status.error}</p>}
			{demo && (
				<p className="note">
					Local simulation · Uses sample repositories and activity. No GitHub account is
					accessed.
				</p>
			)}
			{profile ? (
				<>
					<p>
						Your GitHub username is visible on your profile. Commits and merged pull requests
						from linked public projects count toward your activity.
					</p>
					<div className="row gh-actions">
						<Link
							className="button primary"
							to={back || "/projects"}
							onClick={() => sessionStorage.removeItem("gh-project")}
						>
							{back ? "Choose a repository" : "Open my projects"}
						</Link>
						<Confirm
							trigger="Disconnect GitHub"
							title="Disconnect GitHub?"
							description={
								"This removes " +
								count +
								(count === 1 ? " repository link" : " repository links") +
								", imported activity and webhook credentials from your projects. Your GitHub repositories stay unchanged."
							}
							action={async () => {
								await api("/github", "DELETE");
								update((v) => v + 1);
							}}
						/>
					</div>
					{!demo && (
						<small>
							Remove any installed webhooks in your GitHub repository settings. You can also
							revoke access under GitHub Settings → Applications.
						</small>
					)}
				</>
			) : (
				<>
					<p>
						Choose a public repository you own for each project. Your GitHub username will
						appear on your profile, along with matching public commits and merged pull
						requests.
					</p>
					{enabled ? (
						<PendingButton
							className="primary"
							action={async () => {
								if (params.get("project"))
									sessionStorage.setItem("gh-project", params.get("project"));
								else sessionStorage.removeItem("gh-project");
								const { url } = await api("/github/connect", "POST");
								if (url) window.location.assign(url);
								else update((v) => v + 1);
							}}
						>
							{demo ? "Connect demo account" : "Continue to GitHub"}
						</PendingButton>
					) : (
						<p className="note">
							GitHub connections are unavailable until the server administrator configures
							OAuth.
						</p>
					)}
				</>
			)}
		</section>
	);
}
function Picker({ link }) {
	const [page, set] = useState(1);
	const [q, search] = useState("");
	const result = useData("/github/repositories?page=" + page);
	if (!result.data) return <Feedback {...result} kind="rows" />;
	const { repos, more } = result.data;
	const rows = repos.filter((r) => r.fullName.toLowerCase().includes(q.trim().toLowerCase()));
	return (
		<div className="stack">
			<label>
				Filter this page
				<input
					type="search"
					value={q}
					onChange={(e) => search(e.target.value)}
					placeholder="Repository name"
				/>
			</label>
			{rows.map((r) => (
				<div className="work-line row" key={r.id}>
					<GitBranch />
					<div className="grow">
						<b>{r.fullName}</b>
						<small>{[r.language, r.branch].filter(Boolean).join(" · ")}</small>
					</div>
					<PendingButton action={() => link(r.id)}>Link repository</PendingButton>
				</div>
			))}
			{!rows.length && (
				<p>{q ? "No matches on this page." : "No public repositories found."}</p>
			)}
			{(more || page > 1) && (
				<div className="row">
					<button disabled={page === 1} onClick={() => set(page - 1)}>
						Previous
					</button>
					<span>{page}</span>
					<button disabled={!more} onClick={() => set(page + 1)}>
						Next
					</button>
				</div>
			)}
		</div>
	);
}
function Hook({ path, r, refresh }) {
	const [hook, set] = useState(null);
	async function generate() {
		set(await api(path + "/hook", "POST"));
		refresh();
	}
	return (
		<details className="gh-hook">
			<summary>
				Automatic updates ·{" "}
				{r.hookAt
					? "Last delivery " + new Date(r.hookAt).toLocaleString()
					: r.hookEnabled
						? "Waiting for delivery"
						: "Set up webhook"}
			</summary>
			<div className="stack">
				<p>
					In{" "}
					<a
						href={"https://github.com/" + r.fullName + "/settings/hooks"}
						target="_blank"
						rel="noreferrer"
					>
						GitHub webhook settings
					</a>
					, add the payload URL and secret below. Choose application/json and subscribe to
					pushes, pull requests and repositories. Keep SSL verification enabled.
				</p>
				{hook ? (
					<>
						<label>
							Payload URL
							<input readOnly value={hook.url} onFocus={(e) => e.target.select()} />
						</label>
						<label>
							Secret · shown once
							<input
								type="password"
								readOnly
								value={hook.secret}
								onFocus={(e) => e.target.select()}
							/>
						</label>
						<button onClick={() => set(null)}>Hide credentials</button>
					</>
				) : r.hookEnabled ? (
					<Confirm
						trigger="Rotate secret"
						title="Replace this webhook secret?"
						description="The existing webhook will stop working until you update its secret on GitHub."
						action={generate}
					/>
				) : (
					<PendingButton action={generate}>Generate webhook secret</PendingButton>
				)}
			</div>
		</details>
	);
}
export function Repository({ id }) {
	const path = "/github/projects/" + id;
	const { socket } = useApp();
	const [version, set] = useState(0);
	const refresh = () => set((v) => v + 1);
	const result = useData(path, null, version);
	const [filter, choose] = useState("All");
	const [notice, show] = useState("");
	useEffect(() => {
		const update = () => set((v) => v + 1);
		socket?.on("work:changed", update).on("connect", update);
		return () => {
			socket?.off("work:changed", update).off("connect", update);
		};
	}, [socket]);
	if (!result.data) return <Feedback {...result} kind="rows" />;
	const { owner, connected, repository: r, demo } = result.data;
	if (!r)
		return (
			<section className="github stack">
				<h2>Project repository</h2>
				{!owner ? (
					<p>The project owner hasn’t linked a repository.</p>
				) : !connected ? (
					<>
						<p>Connect your GitHub account to select a public repository for this project.</p>
						<Link className="button primary" to={"/settings/github?project=" + id}>
							Connect GitHub
						</Link>
					</>
				) : (
					<>
						<p>
							{demo ? "Local simulation · Sample repositories only. " : ""}Choose one public
							repository you own. Everyone on the team can see imported activity. Public
							projects also show matching contributions on member profiles.
						</p>
						<Picker
							link={async (repoId) => {
								await api(path, "POST", { id: repoId });
								choose("All");
								show("");
								refresh();
							}}
						/>
					</>
				)}
			</section>
		);
	const events = r.events.filter((e) => filter === "All" || e.type === filter);
	return (
		<section className="github stack">
			<div className="row gh-actions">
				<div className="grow">
					<h2>
						{demo ? (
							r.fullName
						) : (
							<a href={"https://github.com/" + r.fullName} target="_blank" rel="noreferrer">
								{r.fullName} ↗
							</a>
						)}
					</h2>
					<small>
						{demo ? "Sample activity · " : ""}
						{[r.language, r.branch, "Synced " + new Date(r.syncedAt).toLocaleString()]
							.filter(Boolean)
							.join(" · ")}
					</small>
				</div>
				{owner && (
					<>
						<PendingButton
							action={async () => {
								show("");
								try {
									await api(path + "/sync", "POST");
									show("Activity refreshed.");
								} finally {
									refresh();
								}
							}}
						>
							<RefreshCw />
							Sync now
						</PendingButton>
						<Confirm
							trigger="Unlink"
							title="Unlink repository?"
							description="This removes imported activity from this project and its members’ profiles. Remove any webhook separately in GitHub."
							action={async () => {
								await api(path, "DELETE");
								refresh();
							}}
						/>
					</>
				)}
			</div>
			{notice && <small role="status">{notice}</small>}
			{owner && !demo && <Hook path={path} r={r} refresh={refresh} />}
			<div className="work-toggle">
				{[
					["All", "All"],
					["commit", "Commits"],
					["pull", "Pull requests"],
				].map(([key, label]) => (
					<button key={key} aria-pressed={filter === key} onClick={() => choose(key)}>
						{label}
					</button>
				))}
			</div>
			<small>
				Up to 100 recent commits on the default branch and 100 recently updated pull requests.
			</small>
			{events.length ? (
				<Events demo={demo} events={events.map((e) => ({ ...e, fullName: r.fullName }))} />
			) : (
				<p>No activity in this view.</p>
			)}
		</section>
	);
}
