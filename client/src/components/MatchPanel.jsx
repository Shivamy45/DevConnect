import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, ChevronRight, ScanSearch, X } from "lucide-react";
import { useData } from "../services/api";
import { Avatar, Mark } from "./Common";
import Skeleton from "./Skeleton";
import "../styles/matches.css";

function MatchRow({ item, project, mode }) {
	const { match } = item;
	const best = match.choices?.[0];
	const names = (group) =>
		group.skills
			.filter((skill) => skill.score > 0)
			.slice(0, 3)
			.map((skill) => skill.name)
			.join(" · ");
	const common = names(best || match.shared);
	const learning = match.learn && names(match.learn);
	const skills = project || (mode === "collaboration" && common) ? common : "Learn " + learning;
	const detail = project ? best.title || "General member" : "@" + item.username;
	return (
		<Link
			className="match-entry"
			to={project ? "/projects/" + item.publicId : "/profile/" + item.username}
		>
			{project ? <Mark item={item} /> : <Avatar person={item} />}
			<div>
				<div className="row">
					<b className="grow">{project ? item.title : item.name}</b>
					<strong aria-label={match.score + " percent match"}>{match.score}%</strong>
				</div>
				<small>{detail}</small>
				<small className="match-skills">{skills}</small>
				{mode === "exchange" && <small>Teach {names(match.teach)}</small>}
			</div>
		</Link>
	);
}

function Section({ section, project = false, mode }) {
	const name = project ? "Projects" : "Developers";
	const to = project
		? "/discover?sort=recommended"
		: "/discover?tab=users&sort=recommended&mode=" + mode;
	return (
		<section>
			<div className="row">
				<h3 className="grow">{name}</h3>
				<Link to={to} aria-label={"View all recommended " + name.toLowerCase()}>
					View all <ArrowUpRight />
				</Link>
			</div>
			{section.items.map((item) => (
				<MatchRow key={item.publicId} item={item} project={project} mode={mode} />
			))}
			{!section.items.length &&
				(section.matching.reason === "ADD_LEARNING_GOALS" ? (
					<Link className="match-hint" to="/settings/skills">
						Add learning goals to find matches.
					</Link>
				) : (
					<p>
						{project ? "No open roles match your skills yet." : "No new developer matches yet."}
					</p>
				))}
		</section>
	);
}

export default function MatchPanel({ mode }) {
	const drawer = useRef(null);
	const [attempt, retry] = useState(0);
	const { data, error } = useData("/recommendations?limit=3", null, attempt);
	const [narrow, setNarrow] = useState(() => matchMedia("(max-width: 1000px)").matches);
	useEffect(() => {
		const screen = matchMedia("(max-width: 1000px)");
		function change() {
			setNarrow(screen.matches);
		}
		screen.addEventListener("change", change);
		return () => screen.removeEventListener("change", change);
	}, []);
	const panel = (
		<>
			<div className="match-heading row">
				<ScanSearch />
				<h2 className="grow" id="matches-title">
					Best matches
				</h2>
				{narrow && (
					<button
						className="icon"
						aria-label="Close matches"
						onClick={() => drawer.current.close()}
					>
						<X />
					</button>
				)}
			</div>
			{error ? (
				<>
					<p>Couldn’t load matches.</p>
					<button onClick={() => retry((a) => a + 1)}>Retry</button>
				</>
			) : !data ? (
				<Skeleton kind="rows" count={3} />
			) : data.projects.matching.reason === "ADD_SKILLS" ? (
				<>
					<p>Add your skills and experience levels to get project and developer recommendations.</p>
					<Link className="button" to="/settings/skills">
						Add skills <ChevronRight />
					</Link>
				</>
			) : (
				<>
					<Section section={data.projects} project />
					<Section section={data.developers[mode]} mode={mode} />
					<Link className="match-hint" to="/settings/skills">
						Edit skills and learning goals <ArrowUpRight />
					</Link>
				</>
			)}
		</>
	);
	return narrow ? (
		<>
			<button
				className="open-matches"
				aria-haspopup="dialog"
				onClick={() => drawer.current.showModal()}
			>
				<ScanSearch /> Best matches <ChevronRight />
			</button>
			<dialog
				ref={drawer}
				className="matches"
				aria-labelledby="matches-title"
				onClick={(event) => {
					if (
						event.target.closest("a") ||
						(event.clientX < event.currentTarget.getBoundingClientRect().left &&
							event.target === event.currentTarget)
					)
						drawer.current.close();
				}}
			>
				{panel}
			</dialog>
		</>
	) : (
		<aside className="matches" aria-labelledby="matches-title">
			{panel}
		</aside>
	);
}
