import { Events } from "./GitHubEvents";
import { useState, useLayoutEffect, useRef } from "react";
import { Lists } from "../pages/Workspace";
import { useApp } from "../context/app";
import { Link, useSearchParams } from "react-router-dom";
import { BookOpen, FolderGit2, Activity, Users } from "lucide-react";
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
	const last = 51 * 7 + today.getUTCDay();
	const [active, activate] = useState(last);
	const date = new Date(start + active * 86400000);
	const counts = new Map();
	for (const date of dates) {
		const key = date.slice(0, 10);
		counts.set(key, (counts.get(key) || 0) + 1);
	}
	const total = dates.filter(
		(date) => Date.parse(date) >= start && Date.parse(date) < end + 86400000,
	).length;
	const count = counts.get(date.toISOString().slice(0,10)) || 0;
	const dayLabel = date.toLocaleDateString(undefined, { dateStyle:"medium", timeZone:"UTC" });
	const summary = dayLabel + " · " + count + (count === 1 ? " contribution" : " contributions");
	function navigate(event) {
		const step = {ArrowLeft:-7, ArrowRight:7, ArrowUp:-1, ArrowDown:1, Home:-active, End:last-active}[event.key];
		if (step === undefined) return;
		event.preventDefault();
		const next = Math.max(0, Math.min(last, active + step));
		activate(next);
		scroll.current.querySelector(".heat").children[next].scrollIntoView({block:"nearest",inline:"nearest"});
	}
	const cells = Array.from({ length: 364 }, (_, i) => {
		const d = new Date(start + i * 86400000);
		const key = d.toISOString().slice(0, 10);
		const n = counts.get(key) || 0;

		return (
			<i
				key={key}
				aria-hidden="true"
				data-current={active===i}
				onPointerEnter={e=>{if(e.pointerType==="mouse" && i<=last) activate(i)}}
				onClick={()=>{if(i<=last) activate(i)}}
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
				<div className="activity-inspector row">
					<strong>{summary}</strong>
					<button type="button" onClick={() => {
						activate(last);
						scroll.current.scrollLeft = scroll.current.scrollWidth;
					}}>Today</button>
				</div>
				<div
					ref={scroll}
					className="heat-scroll"
					tabIndex={0}
					role="slider"
					aria-label="Contribution date"
					aria-valuemin={0}
					aria-valuemax={last}
					aria-valuenow={active}
					aria-valuetext={summary}
					onKeyDown={navigate}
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
	const { user } = useApp();
	const [params, set] = useSearchParams();
	const own = user?.publicId === person.publicId;
	const tabs = [
		["Overview", BookOpen],
		["Projects", FolderGit2],
		["Activity", Activity],
		...(own ? [["Network", Users]] : []),
	];
	const view = tabs.find(([name]) => name.toLowerCase() === params.get("tab"))?.[0] || "Overview";
	const result = useData(person.sample ? null : "/work/portfolio/" + person.publicId);
	if (person.sample) return <p>Sample developer · Local preview</p>;
	if (!result.data) return <Feedback {...result} kind="rows" />;
	const { projects, dates, github } = result.data;
	return (
		<div className="portfolio">
			<div className="work-tabs">
				{tabs.map(([s, Icon]) => (
					<button key={s} aria-pressed={s === view} onClick={() => set(s === "Overview" ? {} : { tab: s.toLowerCase() })}>
						<Icon />
						{s}
						{s === "Projects" && <small>{projects.length}</small>}
					</button>
				))}
			</div>
			{view === "Network" && <Lists kind="network" />}
			{(view === "Overview" || view === "Projects") && (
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
			{(view === "Overview" || view === "Activity") && (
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
