import Vista from "../components/Vista";
import { useState, useEffect } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Plus, UserPlus } from "lucide-react";
import { api, useData } from "../services/api";
import { useApp } from "../context/app";
import { Avatar, Feedback, Submit } from "../components/Common";
import Choice from "../components/Choice";
import Confirm from "../components/Confirm";
import Skills from "../components/Skills";

export function RoleChoice({ item }) {
	const open = item.openings.filter((o) => !o.filled);
	const general = item.maxMembers - 1 - item.members.length - open.length;
	const options = [
		...(general > 0 ? [["general", "General member"]] : []),
		...open.map((o) => [o.publicId, o.title]),
	];
	if (!open.length) return null;
	return (
		<Choice label="Role" name="openingId" options={options} defaultValue={options[0][0]} />
	);
}
export function RoleEditor({ rows, setRows, available }) {
	function patch(key, changes) {
		setRows(rows.map((o) => (o.key === key ? { ...o, ...changes } : o)));
	}
	return (
		<section className="roles stack">
			<h2>Team roles</h2>
			<p>
				Each role reserves one spot. Other spots are open to general members. A weight of 5
				gives a skill the most influence on matching.
			</p>
			{rows.map((role, i) => (
				<div key={role.key} className="role">
					<div className="row">
						<label className="grow">
							Role title
							<input
								maxLength={60}
								required
								placeholder="Frontend developer"
								value={role.title}
								onChange={(e) => patch(role.key, { title: e.target.value })}
							/>
						</label>
						{role.filled ? (
							<strong>Filled</strong>
						) : (
							<button
								type="button"
								className="warn"
								onClick={() => setRows(rows.filter((o) => o.key !== role.key))}
							>
								Remove role
							</button>
						)}
					</div>
					<Skills
						heading={"Role " + (i + 1) + " skills"}
						rows={role.skills}
						setRows={(skills) => patch(role.key, { skills })}
						weighted
					/>
				</div>
			))}
			{rows.length > available ? (
				<p role="alert">Increase team size or remove an unfilled role.</p>
			) : (
				<small>{available - rows.length} general spots remaining</small>
			)}
			<button
				type="button"
				disabled={rows.length >= Math.min(50, available)}
				onClick={() =>
					setRows([...rows, { key: crypto.randomUUID(), title: "", skills: [] }])
				}
			>
				<Plus />
				Add role
			</button>
		</section>
	);
}
function Invitation({ item }) {
	const go = useNavigate();
	const [name, setName] = useState("");
	const [query, search] = useState("");
	useEffect(() => {
		const timer = setTimeout(() => search(name.trim()), 300);
		return () => clearTimeout(timer);
	}, [name]);
	const result = useData(query.length >= 2 ? "/users/search" : null, { q: query, limit: 6 });
	const matches =
		result.data?.users?.filter(
			(p) =>
				p.publicId !== item.owner.publicId &&
				!item.members.some((m) => m.publicId === p.publicId),
		) || [];
	const selected = matches.find((p) => p.username === name);
	return (
		<Submit
			label="Send invitation"
			action={async ({ openingId, message }) => {
				await api("/collaboration-requests/invite", "POST", {
					username: name.trim(),
					message,
					openingId: openingId === "general" ? undefined : openingId,
					projectPublicId: item.publicId,
				});
				go("/network?view=invitations/outgoing");
			}}
		>
			<label>
				Developer username
				<input
					value={name}
					onChange={(e) => setName(e.target.value.replace(/^@/, "").toLowerCase())}
					minLength={3}
					maxLength={50}
					autoComplete="off"
					required
					placeholder="Search by name or username"
				/>
			</label>
			{selected ? (
				<div className="row">
					<Avatar person={selected} />
					{selected.name} · @{selected.username}
				</div>
			) : (
				query === name &&
				query.length >= 2 && (
					<div className="suggestions">
						{matches.map((person) => (
							<button
								type="button"
								key={person.publicId}
								onClick={() => setName(person.username)}
							>
								<Avatar person={person} />
								{person.name} <small>@{person.username}</small>
							</button>
						))}
						{!matches.length && (
							<small>
								{result.loading
									? "Searching…"
									: result.error?.message ||
										"No eligible developers found. Enter the exact username."}
							</small>
						)}
					</div>
				)
			)}
			<RoleChoice item={item} />
			<label>
				Message (optional)
				<textarea
					name="message"
					maxLength={500}
					placeholder="What would you like them to work on?"
				/>
			</label>
		</Submit>
	);
}
export default function Team() {
	const { id } = useParams(),
		{ user } = useApp(),
		go = useNavigate();
	const [version, refresh] = useState(0);
	const path = "/projects/" + id;
	const result = useData(path, null, version);
	const item = result.data?.project;
	if (!item) return <Feedback {...result} />;
	if (item.owner.publicId !== user.publicId)
		return <Feedback>Only the project owner can manage this team.</Feedback>;
	return (
		<main className="wrap team-screen">
			<Link to={path}>Back to {item.title}</Link>
			<div className="vista-heading">
				<h1>Manage team</h1>
				<Vista icon="heart" />
			</div>
			<div className="team-columns">
				<section>
					<h2>
						Members · {item.members.length + 1} of {item.maxMembers}
					</h2>
					<div className="list">
						{[item.owner, ...item.members].map((person) => (
							<div key={person.publicId} className="row">
								<Avatar person={person} />
								<div className="grow">
									<Link to={"/profile/" + person.username}>{person.name}</Link>
									<small>
										{person === item.owner
											? "Owner"
											: item.openings.find((o) => o.publicId === person.openingId)?.title ||
												"General member"}
									</small>
								</div>
								{person !== item.owner && item.status !== "COMPLETED" && (
									<Confirm
										trigger="Remove"
										title={"Remove " + person.name + "?"}
										description="They’ll lose access to this workspace and team chat."
										action={async () => {
											await api(path + "/members/" + person.username, "DELETE");
											refresh((v) => v + 1);
										}}
									/>
								)}
							</div>
						))}
					</div>
					<div className="stack">
						<Link to={path + "/edit"}>Edit project and roles</Link>
						<Link to="/network?view=applications/incoming">Review applications</Link>
						<Link to="/network?view=invitations/outgoing">Manage sent invitations</Link>
					</div>
				</section>
				<section>
					<h2 className="row">
						<UserPlus />
						Invite a developer
					</h2>
					{item.status === "OPEN" ? (
						<Invitation key={version} item={item} />
					) : (
						<p>
							{item.status === "COMPLETED"
								? "This project is complete."
								: "The team is full. Increase team size to invite more people."}
						</p>
					)}
				</section>
			</div>
			<div className="row actions">
				{item.status === "IN_PROGRESS" && (
					<Confirm
						trigger="Complete project"
						title="Mark this project complete?"
						description="Recruitment will close and chat will become read-only. This cannot be undone."
						action={async () => {
							await api(path + "/status", "PATCH", { status: "COMPLETED" });
							go(path);
						}}
					/>
				)}
				<Confirm
					trigger="Delete project"
					title={"Delete " + item.title + "?"}
					description="This permanently removes the project, pending requests, chat and attachments for everyone."
					action={async () => {
						await api(path, "DELETE");
						go("/projects", { replace: true });
					}}
				/>
			</div>
		</main>
	);
}
