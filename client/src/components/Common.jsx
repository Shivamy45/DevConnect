import Skeleton from "./Skeleton";
import { useState } from "react";
import { Link } from "react-router-dom";
import {
	ArrowLeft,
	ArrowRight,
	Bookmark,
	Expand,
	Shrink,
	Box,
	Braces,
	Layers,
	Orbit,
	Radio,
	AudioLines,
	Sprout,
	Network,
	BookOpen,
	Palette,
	Activity,
} from "lucide-react";
import { useApp } from "../context/app";
const icons = [
	Orbit,
	Activity,
	Sprout,
	Braces,
	AudioLines,
	Layers,
	BookOpen,
	Radio,
	Palette,
	Box,
	Network,
];
const colors = ["#b59bff", "#5bd4b3", "#a8d982", "#ffa276", "#f18fc7", "#74b9ff", "#ffd677"];
const hash = (s) => [...(s || "")].reduce((n, c) => n + c.charCodeAt(), 0);
export function Avatar({ person }) {
	const name = person?.name || "Deleted user";
	const [broken, set] = useState(null);
	return person?.profilePic?.url && broken !== person.profilePic.url ? (
		<img
			width="44"
			height="44"
			className="avatar"
			src={person.profilePic.url}
			alt=""
			onError={() => set(person.profilePic.url)}
		/>
	) : (
		<span aria-hidden className="avatar" style={{ "--ink": colors[hash(name) % 7] }}>
			{name
				.split(" ")
				.map((x) => x[0])
				.slice(0, 2)
				.join("")}
		</span>
	);
}
export function Mark({ item }) {
	const n = item.sample ? Number(item.publicId.slice(5)) : hash(item.title);
	const Icon = icons[n % icons.length];
	return (
		<span className="mark" style={{ "--ink": colors[n % 7] }}>
			<Icon size={25} strokeWidth={2} />
		</span>
	);
}
export function Tags({ item }) {
	const skills = item.requiredSkills || item.skills?.map((x) => x.skill) || [];
	return (
		<div className="tags">
			{skills.map((s) => (
				<span key={s.name}>{s.name}</span>
			))}
		</div>
	);
}
export function Time({ date }) {
	const [now] = useState(Date.now);
	const hrs = Math.max(0, Math.floor((now - new Date(date)) / 3600000));
	return (
		<time dateTime={date}>
			{hrs < 1
				? "Just now"
				: hrs < 24
					? hrs + "h ago"
					: hrs < 720
						? Math.floor(hrs / 24) + "d ago"
						: new Date(date).toLocaleDateString()}
		</time>
	);
}
export function Save({ item }) {
	const { saved, toggle } = useApp();
	const on = saved.includes(item.publicId);
	const label = (on ? "Unsave " : "Save ") + (item.title || item.name);
	return (
		<button
			type="button"
			aria-pressed={on}
			aria-label={label}
			title={label}
			className="icon save"
			onClick={() => toggle(item.publicId)}
		>
			<Bookmark size={19} fill={on ? "currentColor" : "none"} />
		</button>
	);
}
export function Card({ item, expanded, onExpand }) {
	const project = !!item.title;
	const person = project ? item.owner : item;
	const path = project
		? "/projects/" + item.publicId
		: "/profile/" + (item.sample ? item.publicId : item.username);
	return (
		<article className="card" data-flow={item.publicId} data-expanded={expanded}>
			<div className="row">
				{project ? <Mark item={item} /> : <Avatar person={item} />}
				<div className="grow">
					<h2>
						<Link to={path}>{item.title || item.name}</Link>
					</h2>
					<small>
						{project
							? "by @" + person?.username
							: item.developerType?.toLowerCase().replace("_", " ") || "Developer"}
					</small>
				</div>
				{onExpand && (
					<button
						className="icon card-expand"
						aria-expanded={expanded}
						aria-label={(expanded ? "Collapse " : "Expand ") + (item.title || item.name)}
						onClick={onExpand}
					>
						{expanded ? <Shrink /> : <Expand />}
					</button>
				)}
				<Save item={item} />
			</div>
			<p>
				{item.description ||
					item.bio ||
					(project ? "View project details" : "View developer profile")}
			</p>
			<Tags item={item} />
			{expanded && (
				<div className="expanded-actions row">
					{project && item.owner?.username && (
						<Link to={"/profile/" + item.owner.username} className="row">
							<Avatar person={item.owner} /> @{item.owner.username}
						</Link>
					)}
					<Link className="button" to={path}>
						{project ? "Open project" : "View profile"} <ArrowRight />
					</Link>
				</div>
			)}
			<footer>
				{project ? (
					<>
						<Status item={item} />
						{item.match?.score != null ? (
							<strong>{item.match.score}% match</strong>
						) : (
							<Time date={item.createdAt} />
						)}
					</>
				) : (
					<>
						<span>@{item.username}</span>
						{item.match?.score != null && <strong>{item.match.score}% match</strong>}
					</>
				)}
			</footer>
		</article>
	);
}
export function Status({ item }) {
	return (
		<span className={"status " + item.status}>
			{
				{ OPEN: "Open to join", IN_PROGRESS: "In progress", COMPLETED: "Completed" }[
					item.status
				]
			}
		</span>
	);
}
export function Pager({ pagination: p, change }) {
	if (!p || (p.page <= 1 && !(p.hasMore || p.totalPages > 1))) return null;
	return (
		<div className="pager row">
			<button disabled={p.page === 1} onClick={() => change(p.page - 1)}>
				<ArrowLeft /> Previous
			</button>
			Page {p.page}
			<button
				disabled={!(p.hasMore || p.totalPages > p.page)}
				onClick={() => change(p.page + 1)}
			>
				Next <ArrowRight />
			</button>
		</div>
	);
}
export function Feedback({ loading, error, children, kind }) {
	if (loading) return <Skeleton kind={kind} />;
	return (
		<div className="empty" role="status">
			{error ? (
				<>
					<p>{error.message}</p>
					<button onClick={() => window.location.reload()}>Retry</button>
				</>
			) : (
				children
			)}
		</div>
	);
}
export function Submit({
	label,
	action,
	children,
	className = "",
	danger = false,
	disabled = false,
}) {
	const [state, set] = useState({});
	return (
		<form
			className={"stack " + className}
			onSubmit={async (e) => {
				e.preventDefault();
				if (state.busy) return;
				const form = e.currentTarget;
				set({ busy: true });
				try {
					const message = await action(Object.fromEntries(new FormData(form)), form);
					set({ message });
				} catch (error) {
					set({ error: error.message });
				}
			}}
		>
			{children}
			{state.error && <p role="alert">{state.error}</p>}
			{state.message && <p role="status">{state.message}</p>}
			<button disabled={state.busy || disabled} className={danger ? "danger" : "primary"}>
				{state.busy ? "Please wait…" : label}
			</button>
		</form>
	);
}
