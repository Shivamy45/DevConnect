import { useReflow } from "../motion/navigation";
import { Repository } from "../components/GitHub";
import { flushSync } from "react-dom";
import ProjectTabs from "../components/ProjectTabs";
import {
	List,
	Search,
	CircleUserRound,
	ArrowLeftRight,
	ArrowUp,
	ArrowDown,
	GripVertical,
	Check,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import {
	CalendarDays,
	CheckCircle2,
	Circle,
	CircleDashed,
	Flag,
	Plus,
	Columns3,
	ArrowLeft,
} from "lucide-react";
import { useApp } from "../context/app";
import { useData, api } from "../services/api";
import { Avatar, Mark, Feedback, Submit } from "../components/Common";
import Choice from "../components/Choice";
import Confirm from "../components/Confirm";

const stages = [
	["todo", "To do", Circle],
	["doing", "In progress", CircleDashed],
	["done", "Done", CheckCircle2],
];
const byDate = (a, b) => (a.due || "z").localeCompare(b.due || "z");
const path = (p) => "/projects/" + p.publicId + "/board";
function Due({ item }) {
	if (!item.due) return null;
	const date = new Date(item.due + "T00:00:00");
	const late = item.status !== "done" && date < new Date(new Date().setHours(0, 0, 0, 0));
	return (
		<time className={late ? "late" : ""} dateTime={item.due} title={item.due}>
			<CalendarDays />
			{date.toLocaleDateString(undefined, {
				month: "short",
				day: "numeric",
				year: date.getFullYear() !== new Date().getFullYear() ? "numeric" : undefined,
			})}
		</time>
	);
}
function Progress({ done, total }) {
	return (
		<div className="row completion">
			<progress max={total || 1} value={done} aria-label="Tasks completed" />
			<small>
				{done} of {total} done
			</small>
		</div>
	);
}
export default function Work() {
	const { id } = useParams();
	const { socket } = useApp();
	const [version, update] = useState(0);
	const refresh = () => update((v) => v + 1);
	const result = useData(id ? "/work/" + id : "/work", null, version);
	useEffect(() => {
		const reload = () => update((v) => v + 1);
		const events = ["work:changed", "connect", "workspace:revoked", "notifications:updated"];
		events.forEach((e) => socket?.on(e, reload));
		window.addEventListener("focus", reload);
		return () => {
			events.forEach((e) => socket?.off(e, reload));
			window.removeEventListener("focus", reload);
		};
	}, [socket]);
	if (!result.data)
		return (
			<main className="wrap section">
				<Feedback {...result} kind="rows" />
			</main>
		);
	return id ? (
		<Board key={id} board={result.data} refresh={refresh} />
	) : (
		<Dashboard projects={result.data.projects} />
	);
}
const widgets = ["tasks", "boards", "milestones"];
const names = { tasks: "My tasks", boards: "Project boards", milestones: "Upcoming milestones" };

function storedLayout(key) {
	try {
		const order = JSON.parse(localStorage.getItem(key));
		if (
			Array.isArray(order) &&
			order.length === widgets.length &&
			widgets.every((w) => order.includes(w))
		)
			return order;
	} catch {
		// Storage is optional.
	}
	return widgets;
}

function Dashboard({ projects }) {
	const { user } = useApp();
	const [filter, set] = useState("Open");
	const key = "dc-dashboard-" + user.publicId;
	const [order, arrange] = useState(() => storedLayout(key));
	const [editing, edit] = useState(false);
	const [over, highlight] = useState(null);
	const [notice, announce] = useState("");
	const tiles = useReflow();
	function move(widget, to) {
		if (!order.includes(widget) || to < 0 || to >= order.length) return;
		const next = order.filter((item) => item !== widget);
		next.splice(to, 0, widget);
		arrange(next);
		try {
			localStorage.setItem(key, JSON.stringify(next));
			announce(names[widget] + " moved to position " + (to + 1));
		} catch {
			announce("Layout changed for this visit only.");
		}
	}

	const assigned = projects.flatMap((p) => p.tasks.map((t) => ({ ...t, p }))).sort(byDate);
	const visible = assigned.filter((t) =>
		filter === "Done" ? t.status === "done" : t.status !== "done" && t.p.status !== "COMPLETED",
	);
	const goals = projects
		.filter((p) => p.status !== "COMPLETED")
		.flatMap((p) => p.milestones.map((m) => ({ ...m, p })))
		.filter((m) => !m.total || m.done < m.total)
		.sort(byDate);
	const panels = {
		tasks: (
			<>
				{visible.length ? (
					visible.map((t) => {
						const [, label, Icon] = stages.find((s) => s[0] === t.status);
						return (
							<Link
								className="row work-line"
								to={path(t.p) + "?task=" + t.id}
								key={t.p.publicId + t.id}
							>
								<Icon className={t.status} aria-label={label} />
								<div className="grow">
									<b>{t.title}</b>
									<small>
										{t.p.title} · {label}
									</small>
								</div>
								<Due item={t} />
							</Link>
						);
					})
				) : (
					<p className="work-empty">
						{filter === "Done" ? "No completed tasks yet." : "No open tasks assigned to you."}
					</p>
				)}
			</>
		),
		boards: (
			<>
				{projects.map((p) => (
					<Link className="work-line row" key={p.publicId} to={path(p)}>
						<Mark item={p} />
						<div className="grow">
							<b>{p.title}</b>
							{p.status === "COMPLETED" ? <small>Completed</small> : <Progress {...p} />}
						</div>
					</Link>
				))}
				{!projects.length && (
					<Link className="work-line row" to="/">
						Find a project to join
					</Link>
				)}
			</>
		),
		milestones: (
			<>
				{goals.map((m) => (
					<Link className="row work-line" key={m.id} to={path(m.p) + "?view=milestones"}>
						<Flag />
						<div className="grow">
							<b>{m.title}</b>
							<small>
								{m.p.title} · {m.done} of {m.total} done
							</small>
						</div>
						<Due item={m} />
					</Link>
				))}
				{!goals.length && <p className="work-empty">No upcoming milestones.</p>}
			</>
		),
	};
	const counts = { tasks: visible.length, boards: projects.length, milestones: goals.length };
	return (
		<main className="wrap section work">
			<div className="row work-head">
				<div className="grow">
					<h1>Dashboard</h1>
					<Link className="personal" to={"/profile/" + user.username}>
						@{user.username}
					</Link>
				</div>
				<button
					className="reorder"
					aria-pressed={editing}
					onClick={() => {
						edit(!editing);
						announce("");
					}}
				>
					{editing ? <Check /> : <ArrowLeftRight />}
					{editing ? "Finish arranging" : "Arrange"}
				</button>
				<Link className="button primary" to="/projects/new">
					<Plus />
					New project
				</Link>
			</div>
			<div className={editing ? "layout-notice" : "sr-only"} role="status">
				{notice ||
					(editing && "Drag a panel or use the arrows. Your layout is saved on this browser.")}
			</div>
			<div className="dashboard-grid" ref={tiles}>
				{order.map((widget, index) => (
					<section
						key={widget}
						className="dashboard-tile"
						data-flow={widget}
						data-over={over === widget}
						data-widget={widget}
						aria-label={names[widget]}
						onDragOver={(event) => {
							if (editing) {
								event.preventDefault();
								highlight(widget);
							}
						}}
						onDrop={(event) => {
							if (!editing) return;
							event.preventDefault();
							highlight(null);
							move(event.dataTransfer.getData("application/x-devconnect-widget"), index);
						}}
					>
						<div
							className="row tile-title"
							draggable={editing}
							onDragStart={(event) => {
								if (!editing) return;
								event.dataTransfer.setData("application/x-devconnect-widget", widget);
								event.dataTransfer.effectAllowed = "move";
							}}
							onDragEnd={() => highlight(null)}
						>
							{editing && <GripVertical />}
							<h2 className="grow">
								{names[widget]} <small>{counts[widget]}</small>
							</h2>
							{editing ? (
								<div className="row reorder-controls">
									<button
										className="icon"
										aria-label={"Move " + names[widget] + " earlier"}
										disabled={!index}
										onClick={() => move(widget, index - 1)}
									>
										<ArrowUp />
									</button>
									<button
										className="icon"
										aria-label={"Move " + names[widget] + " later"}
										disabled={index === order.length - 1}
										onClick={() => move(widget, index + 1)}
									>
										<ArrowDown />
									</button>
								</div>
							) : widget === "tasks" ? (
								<div className="work-toggle">
									{["Open", "Done"].map((f) => (
										<button key={f} aria-pressed={filter === f} onClick={() => set(f)}>
											{f}
										</button>
									))}
								</div>
							) : (
								widget === "boards" && <Link to="/projects">My projects</Link>
							)}
						</div>
						{panels[widget]}
					</section>
				))}
			</div>
		</main>
	);
}
function Board({ board: b, refresh }) {
	const [params, set] = useSearchParams();
	const { user } = useApp();
	const columns = useReflow();
	const [mine, filter] = useState(false);
	const [goal, select] = useState("all");
	const [query, search] = useState("");
	const [compact, showList] = useState(false);
	function changeLayout(next) {
		if (next === compact) return;
		if (!document.startViewTransition || matchMedia("(prefers-reduced-motion: reduce)").matches) {
			showList(next);
			return;
		}
		const transition = document.startViewTransition(() => flushSync(() => showList(next)));
		transition.ready.catch(() => {});
	}
	const [drag, hover] = useState("");
	const [error, fail] = useState("");
	const [busy, wait] = useState(false);
	const repo = params.get("view") === "repository";
	const goals = params.get("view") === "milestones";
	const kind = goals ? "milestones" : "tasks";
	const key = params.get(goals ? "goal" : "task");
	const item = b[kind].find((t) => t.id === key);
	const locked = b.status === "COMPLETED";
	const editable = !locked && (!goals || b.owner);
	const base = goals ? { view: "milestones" } : {};
	const close = () => set(base, { replace: true });
	const selected = b.milestones.some((m) => m.id === goal) ? goal : "all";
	const term = query.trim().toLowerCase();
	const tasks = b.tasks.filter(
		(t) =>
			(!term ||
				t.title.toLowerCase().includes(term) ||
				t.description?.toLowerCase().includes(term)) &&
			(!mine || t.assignee === user.publicId) &&
			(selected === "all" || selected === t.milestone),
	);
	async function mutate(id, value, revision) {
		const endpoint = "/work/" + b.publicId + "/" + kind;
		try {
			await api(endpoint + (id ? "/" + id : ""), value ? (id ? "PATCH" : "POST") : "DELETE", {
				revision,
				value,
			});
			if (value && !goals) {
				if (!id) search("");
				if (mine && value.assignee !== user.publicId) filter(false);
				if (goal !== value.milestone) select("all");
			}
		} finally {
			refresh();
		}
	}
	async function move(id, status) {
		const task = b.tasks.find((t) => t.id === id);
		if (!task || busy || task.status === status || locked) return;
		wait(true);
		fail("");
		const { title, description, priority, assignee, milestone, due } = task;
		try {
			await mutate(
				id,
				{ title, description, priority, assignee, milestone, due, status },
				b.revision,
			);
		} catch (e) {
			fail(e.message);
		} finally {
			wait(false);
		}
	}
	const done = b.tasks.filter((t) => t.status === "done").length;
	return (
		<main className="wrap section work project-board">
			<div className="row work-head">
				<Mark item={b} />
				<h1 className="grow">{b.title}</h1>
				<Progress total={b.tasks.length} done={done} />
				{!repo && editable && !key && (
					<button
						className="primary"
						onClick={() => set({ ...base, [goals ? "goal" : "task"]: "new" })}
					>
						<Plus />
						{goals ? "New milestone" : "New task"}
					</button>
				)}
			</div>
			<ProjectTabs
				id={b.publicId}
				owner={b.owner}
				active={repo ? "Repository" : goals ? "Milestones" : "Board"}
			/>
			{locked && <p className="note">This project is complete. Its board is read-only.</p>}
			{error && <p role="alert">{error}</p>}
			{repo ? (
				<Repository id={b.publicId} />
			) : key ? (
				item || (key === "new" && editable) ? (
					<WorkEditor
						initialStage={stages.find(([stage]) => stage === params.get("stage"))?.[0]}
						initialGoal={selected}
						key={kind + key}
						{...{ item, goals, editable, close, mutate, b }}
					/>
				) : (
					<div className="work-empty">
						Item unavailable. <button onClick={close}>Go back</button>
					</div>
				)
			) : goals ? (
				<section>
					{b.milestones
						.slice()
						.sort(byDate)
						.map((m) => {
							const linked = b.tasks.filter((t) => t.milestone === m.id);
							const finished = linked.filter((t) => t.status === "done").length;
							return (
								<div className="work-line row goal" key={m.id}>
									<Flag />
									<div className="grow">
										<b>{m.title}</b>
										<Progress total={linked.length} done={finished} />
									</div>
									<Due
										item={{
											...m,
											status: linked.length && finished === linked.length ? "done" : "todo",
										}}
									/>
									<button
										onClick={() => {
											search("");
											select(m.id);
											filter(false);
											set({});
										}}
									>
										View tasks
									</button>
									{editable && <button onClick={() => set({ ...base, goal: m.id })}>Edit</button>}
								</div>
							);
						})}
					{!b.milestones.length && (
						<p className="work-empty">No milestones yet. The project owner can add one.</p>
					)}
				</section>
			) : (
				<>
					<div className="board-tools row">
						<div className="work-toggle">
							{["All tasks", "Assigned to me"].map((s, i) => (
								<button key={s} aria-pressed={mine === !!i} onClick={() => filter(!!i)}>
									{s}
								</button>
							))}
						</div>
						{!!b.milestones.length && (
							<Choice
								compact
								label="Filter by milestone"
								value={selected}
								onChange={select}
								options={[["all", "All milestones"], ...b.milestones.map((m) => [m.id, m.title])]}
							/>
						)}
						<label className="task-search">
							<Search />
							<input
								type="search"
								aria-label="Search tasks"
								placeholder="Search tasks"
								value={query}
								onChange={(e) => search(e.target.value)}
							/>
						</label>
						<div className="work-toggle task-layout">
							{[
								[Columns3, "Board view"],
								[List, "List view"],
							].map(([Icon, title], i) => (
								<button
									key={title}
									title={title}
									aria-label={title}
									aria-pressed={compact === !!i}
									onClick={() => changeLayout(!!i)}
								>
									<Icon />
								</button>
							))}
						</div>
					</div>
					<div className={compact ? "kanban task-list" : "kanban"} ref={columns}>
						{stages.map(([status, label, Icon]) => {
							const list = tasks.filter((t) => t.status === status);
							return (
								<section
									key={status}
									aria-label={label}
									data-stage={status}
									className={drag === status ? "over" : ""}
									onDragOver={(e) => {
										e.preventDefault();
										hover(status);
									}}
									onDragLeave={(e) => {
										if (!e.currentTarget.contains(e.relatedTarget)) hover("");
									}}
									onDrop={(e) => {
										e.preventDefault();
										hover("");
										move(e.dataTransfer.getData("text/plain"), status);
									}}
								>
									<h2 className="row">
										<Icon className={status} />
										{label}
										<small>{list.length}</small>
										{editable && (
											<button
												className="icon"
												aria-label={"New task in " + label}
												onClick={() => set({ task: "new", stage: status })}
											>
												<Plus />
											</button>
										)}
									</h2>
									{list.map((t) => {
										const person = b.people.find((p) => p.publicId === t.assignee);
										const milestone = b.milestones.find((m) => m.id === t.milestone);
										return (
											<Link
												to={"?task=" + t.id}
												draggable={!locked}
												onDragStart={(e) => {
													e.dataTransfer.setData("text/plain", t.id);
													e.dataTransfer.effectAllowed = "move";
												}}
												onDragEnd={() => hover("")}
												key={t.id}
												className="ticket"
												data-flow={t.id}
											>
												<div className="ticket-title">
													<b>{t.title}</b>
													<small
														className={"priority " + t.priority}
														aria-label={t.priority + " priority"}
													>
														<i />
														{t.priority}
													</small>
												</div>
												{milestone ? (
													<small className="task-milestone">
														<Flag />
														{milestone.title}
													</small>
												) : (
													<span />
												)}
												<div className="row task-meta">
													{person ? <Avatar person={person} /> : <CircleUserRound />}
													<small className="grow">{person?.name || "Unassigned"}</small>
													<Due item={t} />
												</div>
											</Link>
										);
									})}
									{!list.length && (
										<p className="work-empty">
											{term || mine || selected !== "all" ? "No matching tasks" : "No tasks yet"}
										</p>
									)}
								</section>
							);
						})}
					</div>
				</>
			)}
		</main>
	);
}
function WorkEditor({ initialStage, initialGoal, item, goals, editable, close, mutate, b }) {
	const [revision] = useState(b.revision);
	const noun = goals ? "milestone" : "task";
	const heading = (item ? (editable ? "Edit " : "View ") : "New ") + noun;
	return (
		<section className="work-editor">
			<div className="row">
				<button onClick={close} aria-label="Back">
					<ArrowLeft />
				</button>
				<h2 className="grow">{heading}</h2>
				{item && b.owner && editable && (
					<Confirm
						trigger={"Delete " + noun}
						title={"Delete " + item.title + "?"}
						description={
							goals
								? "Tasks will stay on the board without this milestone."
								: "This permanently removes the task."
						}
						action={async () => {
							await mutate(item.id, undefined, revision);
							close();
						}}
					/>
				)}
			</div>
			{!editable ? (
				<div className="stack">
					<h2>{item.title}</h2>
					<p className="copy">{item.description}</p>
					<Due item={item} />
				</div>
			) : (
				<Submit
					label={item ? "Save changes" : "Create " + noun}
					className="work-fields"
					action={async (value) => {
						for (const k of ["milestone", "assignee"]) if (value[k] === "none") value[k] = "";
						await mutate(item?.id, value, revision);
						close();
					}}
				>
					<div className="stack">
						<label>
							Title
							<input required name="title" maxLength={120} defaultValue={item?.title} />
						</label>
						{!goals && (
							<label>
								Description
								<textarea name="description" maxLength={2000} defaultValue={item?.description} />
							</label>
						)}
						{b.revision !== revision && (
							<p role="alert">The board changed. Reopen this editor to use the latest version.</p>
						)}
					</div>
					<div className="stack">
						{!goals && (
							<>
								<Choice
									label="Status"
									name="status"
									defaultValue={item?.status || initialStage || "todo"}
									options={stages}
								/>
								<Choice
									label="Assignee"
									name="assignee"
									defaultValue={item?.assignee || "none"}
									options={[
										["none", "Unassigned"],
										...b.people.map((p) => [p.publicId, p.name + " (@" + p.username + ")"]),
									]}
								/>
								<Choice
									label="Priority"
									name="priority"
									defaultValue={item?.priority || "Medium"}
									options={["Low", "Medium", "High"].map((p) => [p, p])}
								/>
								<Choice
									label="Milestone"
									name="milestone"
									defaultValue={
										item?.milestone || (!item && initialGoal !== "all" ? initialGoal : "none")
									}
									options={[["none", "No milestone"], ...b.milestones.map((m) => [m.id, m.title])]}
								/>
							</>
						)}
						<label>
							Due date
							<input name="due" type="date" defaultValue={item?.due} />
						</label>
					</div>
				</Submit>
			)}
		</section>
	);
}
