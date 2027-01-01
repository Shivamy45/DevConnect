import { useReflow } from "../motion/navigation";
import Choice from "../components/Choice";
import { Orbit, List, ListFilter } from "lucide-react";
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
	all: "No applications, invitations or connection requests yet.",
	connections: "You have no connections yet.",
	incoming: "No connection requests to review.",
	outgoing: "You haven’t sent any connection requests.",
	"applications/incoming": "No project applications to review.",
	"applications/outgoing": "You haven’t applied to any projects.",
	"invitations/incoming": "No project invitations to review.",
	"invitations/outgoing": "You haven’t sent any project invitations.",
};
const requestFilters = [
	["all", "All"],
	["applications/outgoing", "Applications sent"],
	["applications/incoming", "Applications received"],
	["invitations/incoming", "Invitations received"],
	["invitations/outgoing", "Invitations sent"],
	["incoming", "Connection requests received"],
	["outgoing", "Connection requests sent"],
];
export function Lists({ kind }) {
	const [params, set] = useSearchParams(),
		{ user, socket } = useApp();
	const [version, reload] = useState(0);
	const [error, fail] = useState("");
	const view = requestFilters.find(([key]) => key === params.get("view"))?.[0] ?? "connections";
	function selectView(next) {
		fail("");
		set({ tab: "network", view: next });
	}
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
	const collab = view === "all" || view.includes("/");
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
			<div className={network ? "network-tools row" : "row"}>
				{network ? (
					<div className="work-toggle" role="group" aria-label="Network sections">
						<button aria-pressed={connections} onClick={() => selectView("connections")}>
							Connections
						</button>
						<button
							aria-pressed={!connections}
							onClick={() => selectView(connections ? "all" : view)}
						>
							My applications
						</button>
					</div>
				) : (
					<h1 className="grow">My projects</h1>
				)}
				{network && !connections && (
					<Choice
						compact
						icon={<ListFilter />}
						label="Filter requests"
						options={requestFilters}
						value={view}
						onChange={selectView}
					/>
				)}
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
						const outgoing = row.sender?.publicId === user.publicId;
						const person = outgoing ? row.receiver : row.sender;
						const connection = view === "all" ? row.type === "CONNECTION" : !collab;
						const actionBase = connection ? "/connections" : "/collaboration-requests";
						const type = connection ? "Connection request" : row.type === "APPLICATION" ? "Application" : "Invitation";
						return (
							<div key={id} className="row" data-flow={id}>
								<Avatar person={person} />
								<div className="grow">
									{view === "all" && (
										<small>
											{type} {outgoing ? "sent" : "received"} ·{" "}
											<time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleDateString()}</time>
										</small>
									)}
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
									(outgoing ? ["cancel"] : ["accept", "reject"]).map((action) => (
										<button key={action} onClick={() => mutate(actionBase + "/" + id + "/" + action)}>
											{action === "cancel" && connection ? "Cancel connection" : action[0].toUpperCase() + action.slice(1)}
										</button>
									))
								) : view === "connections" ? (
									actions(row, person)
								) : (
									<small className="capitalize">{row.status.toLowerCase()}</small>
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
