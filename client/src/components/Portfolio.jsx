import Vista from "./Vista";
import { Events } from "./GitHubEvents";
import { useState, useLayoutEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { BookOpen, FolderGit2, Activity } from "lucide-react";
import { useData } from "../services/api";
import { Feedback, Mark } from "./Common";

function Calendar({ dates, linked }) {
	const [today] = useState(() => new Date());
	const scroll = useRef(null);
	useLayoutEffect(() => {
		scroll.current.scrollLeft = scroll.current.scrollWidth;
	}, []);
	const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
	const start = end - (51 * 7 + today.getUTCDay()) * 86400000;
	const counts = new Map();
	for (const date of dates) {
		const key = date.slice(0, 10);
		counts.set(key, (counts.get(key) || 0) + 1);
	}
	const total = dates.filter(
		(date) => Date.parse(date) >= start && Date.parse(date) < end + 86400000,
	).length;
	const cells = Array.from({ length: 364 }, (_, i) => {
		const d = new Date(start + i * 86400000);
		const key = d.toISOString().slice(0, 10);
		const n = counts.get(key) || 0;

		return (
			<i
				key={key}
				aria-hidden="true"
				title={key + " · " + n + " contributions"}
				data-level={d > end ? "future" : Math.min(n, 4)}
			>
				{i % 7 === 0 && d.getUTCDate() <= 7 && i < 350 && (
					<span>{d.toLocaleDateString("en", { month: "short", timeZone: "UTC" })}</span>
				)}
			</i>
		);
	});
	return (
		<section className="contrib">
			<h2>
				{total} {total === 1 ? "contribution" : "contributions"} in the last 52 weeks
			</h2>
			<div className="heat-box">
				<div
					ref={scroll}
					className="heat-scroll"
					tabIndex={0}
					role="region"
					aria-label="Weekly activity calendar"
				>
					<div className="heat">{cells}</div>
				</div>
				<div className="row">
					<small className="grow">
						Public projects started or joined and assigned tasks completed
						{linked ? " plus linked commits and merged pull requests" : ""} · UTC
					</small>
					<small className="row">
						Less{" "}
						{[0, 1, 2, 3, 4].map((n) => (
							<i key={n} data-level={n} />
						))}{" "}
						More
					</small>
				</div>
			</div>
		</section>
	);
}
export default function Portfolio({ person }) {
	const [view, set] = useState("Overview");
	const result = useData(person.sample ? null : "/work/portfolio/" + person.publicId);
	if (person.sample)
		return (
			<div className="portfolio">
				<Vista layout="cover" />
				<p>Sample developer · Local preview</p>
			</div>
		);
	if (!result.data) return <Feedback {...result} kind="rows" />;
	const { projects, dates, github } = result.data;
	return (
		<div className="portfolio">
			<Vista
				layout="cover"
				icon={view === "Projects" ? "folder" : view === "Activity" ? "code" : "star"}
			/>
			<div className="work-tabs">
				{[
					["Overview", BookOpen],
					["Projects", FolderGit2],
					["Activity", Activity],
				].map(([s, Icon]) => (
					<button key={s} aria-pressed={s === view} onClick={() => set(s)}>
						<Icon />
						{s}
						{s === "Projects" && <small>{projects.length}</small>}
					</button>
				))}
			</div>
			{view !== "Activity" && (
				<>
					<h2>{view === "Overview" ? "Recent public projects" : "Public projects"}</h2>
					<div className="repo-grid">
						{projects.slice(0, view === "Overview" ? 4 : undefined).map((p) => (
							<Link key={p.publicId} to={"/projects/" + p.publicId}>
								<div className="row">
									<Mark item={p} />
									<b>{p.title}</b>
								</div>
								<p>{p.description}</p>
								{p.repository && <small>Repository · {p.repository}</small>}
								<small>
									{p.owner ? "Owner" : "Member"} · {p.status.toLowerCase().replace("_", " ")}
								</small>
							</Link>
						))}
					</div>
					{!projects.length && <p className="work-empty">No public projects yet.</p>}
				</>
			)}
			{view !== "Projects" && (
				<>
					<Calendar dates={dates.concat(github?.dates || [])} linked={!!github} />
					{github && (
						<section className="gh-profile">
							<h2>
								{github.demo ? "Sample GitHub activity" : "GitHub activity"} ·{" "}
								{github.demo ? (
									"@" + github.login
								) : (
									<a
										target="_blank"
										rel="noreferrer"
										href={"https://github.com/" + github.login}
									>
										@{github.login}
									</a>
								)}
							</h2>
							<small>
								{github.commits} {github.commits === 1 ? "commit" : "commits"} ·{" "}
								{github.merged} merged{" "}
								{github.merged === 1 ? "pull request" : "pull requests"} from linked public
								projects
							</small>
							<Events
								showRepo
								events={github.activity.slice(0, view === "Overview" ? 3 : 12)}
								demo={github.demo}
							/>
						</section>
					)}
					<h2>Project activity</h2>
					{projects
						.slice()
						.sort((a, b) => String(b.joined).localeCompare(String(a.joined)))
						.map((p) => (
							<Link className="work-line row" key={p.publicId} to={"/projects/" + p.publicId}>
								<FolderGit2 />
								<span className="grow">
									{p.owner ? "Created" : "Joined"} <b>{p.title}</b>
								</span>
								<small>{p.joined && new Date(p.joined).toLocaleDateString()}</small>
							</Link>
						))}
					{!projects.length && <p className="work-empty">No public activity yet.</p>}
				</>
			)}
		</div>
	);
}
