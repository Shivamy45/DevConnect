import { useReflow } from "../motion/navigation";
import { Orbit, List } from "lucide-react";
import Confirm from "../components/Confirm";
import { lazy, Suspense, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { api, useData } from "../services/api";
import { useApp } from "../context/app";
import { Avatar, Card, Feedback, Pager } from "../components/Common";
const listOnly = "(max-width: 820px), (pointer: coarse) and (max-height: 500px)";
const ConnectionMap = lazy(() => import("../components/ConnectionMap"));
function MessageContact({ person }) {
	const navigate = useNavigate();
	const [busy, setBusy] = useState(false);
	const [error, fail] = useState("");
	async function start() {
		setBusy(true);
		try {
			const { conversation } = await api("/conversations", "POST", {
				kind: "direct",
				participants: [person.publicId],
			});
			navigate("/messages/" + conversation.publicId);
		} catch (e) {
			fail(e.message);
		} finally {
			setBusy(false);
		}
	}
	return (
		<>
			<button onClick={start} disabled={busy}>
				Message
			</button>
			{error && <p role="alert">{error}</p>}
		</>
	);
}
const networkEmpty = {
	connections: "You have no connections yet.",
	incoming: "No connection requests to review.",
	outgoing: "You haven’t sent any connection requests.",
	"applications/incoming": "No project applications to review.",
	"applications/outgoing": "You haven’t applied to any projects.",
	"invitations/incoming": "No project invitations to review.",
	"invitations/outgoing": "You haven’t sent any project invitations.",
};
const views = {
	connections: "Connections",
	incoming: "Requests",
	outgoing: "Sent",
	"applications/incoming": "Applicants",
	"applications/outgoing": "My applications",
	"invitations/incoming": "Invitations",
	"invitations/outgoing": "Invited",
};
export function Lists({ kind }) {
	const [params, set] = useSearchParams(),
		{ user, socket } = useApp();
	const [version, reload] = useState(0);
	const [error, fail] = useState("");
	const view = Object.hasOwn(views, params.get("view")) ? params.get("view") : "connections";
	const network = kind === "network";
	const list = useReflow();
	const connections = network && view === "connections";
	const [map, showMap] = useState(true);
	const [compact, setCompact] = useState(() => matchMedia(listOnly).matches);
	useEffect(() => {
		if (!network) return;
		const media = matchMedia(listOnly);
		const update = () => setCompact(media.matches);
		media.addEventListener("change", update);
		return () => media.removeEventListener("change", update);
	}, [network]);
	const canMap = connections && !compact;
	const collab = view.includes("/");
	const base = collab ? "/collaboration-requests" : "/connections";
	const path = network
		? view === "connections"
			? base
			: base + "/" + view
		: "/users/me/projects";
	const data = useData(
		path +
			(connections ? "?limit=8&page=" : "?page=") +
			(params.get("page") || 1),
		null,
		version,
	);
	useEffect(() => {
		const sync = () => reload((v) => v + 1);
		socket?.on("notifications:updated", sync);
		return () => {
			socket?.off("notifications:updated", sync);
		};
	}, [socket]);
	const rows = Object.values(data.data || {}).find(Array.isArray) || [];
	async function mutate(route) {
		try {
			await api(route, "PATCH");
			fail("");
			reload((v) => v + 1);
		} catch (e) {
			fail(e.message);
		}
	}
	function actions(row, person) {
		return (
			<div className="contact-actions row">
				<MessageContact person={person} />
				<Confirm
					trigger="Remove"
					title={"Remove " + person.name + "?"}
					description="You’ll no longer be connected."
					action={async () => {
						await api("/connections/" + row.publicId, "DELETE");
						reload((v) => v + 1);
					}}
				/>
			</div>
		);
	}
	const Container = network ? "section" : "main";
	return (
		<Container className={network ? "profile-network" : "wrap section"}>
			<div className="row">
				{network ? <h2 className="grow">{views[view]}</h2> : <h1 className="grow">My projects</h1>}
				{canMap && (
					<div className="work-toggle" role="group" aria-label="Connection view">
						<button aria-pressed={map} onClick={() => showMap(true)}>
							<Orbit /> Map
						</button>
						<button aria-pressed={!map} onClick={() => showMap(false)}>
							<List /> List
						</button>
					</div>
				)}
				{kind === "projects" && (
					<Link className="button primary" to="/projects/new">
						New project
					</Link>
				)}
			</div>
			{network && (
				<div className="filter row">
					{Object.entries(views).map(([key, label]) => (
						<button key={key} aria-pressed={view === key} onClick={() => set({ tab: "network", view: key })}>
							{label}
						</button>
					))}
				</div>
			)}
			{error && <p role="alert">{error}</p>}
			{rows.length && canMap && map ? (
				<Suspense fallback={<Feedback loading kind="rows" />}>
					<ConnectionMap rows={rows} user={user} actions={actions} />
				</Suspense>
			) : rows.length ? (
				<div
					ref={list}
					className={
						kind === "projects"
							? "grid-list"
							: network && view === "connections"
								? "connections-grid"
								: "list"
					}
				>
					{rows.map((row) => {
						const id = row.publicId;
						if (kind === "projects")
							return <Card key={id} item={row} />;
						const person = row.sender?.publicId === user.publicId ? row.receiver : row.sender;
						return (
							<div key={id} className="row" data-flow={id}>
								<Avatar person={person} />
								<div className="grow">
									<Link to={"/profile/" + person?.username}>{person?.name}</Link>
									{row.project && (
										<>
											{" "}
											· <Link to={"/projects/" + row.project.publicId}>{row.project.title}</Link>
										</>
									)}
									{row.openingTitle && <small>Role · {row.openingTitle}</small>}
									<small>{view === "connections" ? "@" + person?.username : row.message}</small>
								</div>
								{row.status.toLowerCase() === "pending" ? (
									(view.endsWith("incoming") ? ["accept", "reject"] : ["cancel"]).map((action) => (
										<button key={action} onClick={() => mutate(base + "/" + id + "/" + action)}>
											{action === "cancel" && !collab ? "Cancel connection" : action}
										</button>
									))
								) : view === "connections" ? (
									actions(row, person)
								) : (
									<small>{row.status.toLowerCase()}</small>
								)}
							</div>
						);
					})}
				</div>
			) : (
				<Feedback {...data} kind={kind === "projects" ? "cards" : "rows"}>
					{network ? networkEmpty[view] : "You haven’t joined a project yet."}{" "}
					{network && view !== "applications/outgoing" ? (
						<Link to="/discover?tab=users">Browse developers</Link>
					) : (
						<Link to="/discover">Explore projects</Link>
					)}
				</Feedback>
			)}
			<Pager
				pagination={data.data?.pagination}
				change={(page) =>
					set(network ? { tab: "network", view, page } : { page })
				}
			/>
		</Container>
	);
}
