import { networkPath } from "../utils/network";
import { useState, useEffect, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
	Plus,
	UserPlus,
	ArrowUpRight,
	Crown,
	Inbox,
	Send,
	Pencil,
	ChevronDown,
} from "lucide-react";
import { api, useData } from "../services/api";
import { useApp } from "../context/app";
import { Avatar, Feedback, Submit, Mark, Status } from "../components/Common";
import Choice from "../components/Choice";
import Confirm from "../components/Confirm";
import ProjectTabs from "../components/ProjectTabs";
import Skills from "../components/Skills";

export function RoleEditor({ rows, setRows, available }) {
	function patch(key, changes) {
		setRows(rows.map((o) => (o.key === key ? { ...o, ...changes } : o)));
	}
	return (
		<section className="roles stack">
			<div className="row">
				<h2 className="grow">Team roles</h2>
				<button
					type="button"
					disabled={rows.length >= Math.min(50, available)}
					onClick={() => setRows([...rows, { key: crypto.randomUUID(), title: "", skills: [] }])}
				>
					<Plus />
					Add role
				</button>
			</div>
			<p>Each role reserves one spot. Leave the rest open to general members.</p>
			{rows.length > 0 && (
				<small>Set a skill’s weight from 1 to 5. Higher weights count more toward a match.</small>
			)}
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
		</section>
	);
}
function Invitation({ item, recipient, roles, role, choose }) {
	const go = useNavigate();
	const { user } = useApp();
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
				p.publicId !== item.owner.publicId && !item.members.some((m) => m.publicId === p.publicId),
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
				go(networkPath(user, "invitations/outgoing"));
			}}
		>
			<label>
				Developer username
				<input
					ref={recipient}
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
							<button type="button" key={person.publicId} onClick={() => setName(person.username)}>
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
			<Choice
				label="Role"
				name="openingId"
				options={roles.map((r) => [r.publicId, r.title])}
				value={role}
				onChange={choose}
			/>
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
	const recipient = useRef(null);
	const [selection, choose] = useState(null);
	const [version, refresh] = useState(0);
	const path = "/projects/" + id;
	const result = useData(path, null, version);
	const item = result.data?.project;
	if (!item) return <Feedback {...result} />;
	if (item.owner.publicId !== user.publicId)
		return <Feedback>Only the project owner can manage this team.</Feedback>;
	const members = [item.owner, ...item.members];
	const roles = item.openings.filter((role) => !role.filled);
	const free = item.maxMembers - members.length;
	const general = free - roles.length;
	const vacancies =
		general > 0
			? [{ publicId: "general", title: "General member", count: general }, ...roles]
			: roles;
	const recruiting = item.status === "OPEN" && vacancies.length > 0;
	const active = vacancies.find((role) => role.publicId === selection) || vacancies[0];
	return (
		<main className="wrap section team-screen">
			<div className="row work-head">
				<Mark item={item} />
				<h1 className="grow">{item.title}</h1>
				<Status item={item} />
				<Link className="button" to={path + "/edit"}>
					<Pencil />
					Edit project
				</Link>
			</div>
			<ProjectTabs id={id} active="Manage team" owner />
			<div className="team-columns">
				<section className="team-members">
					<div className="row">
						<h2 className="grow">Members</h2>
						<small>
							{members.length} of {item.maxMembers} spots filled
						</small>
					</div>
					<progress aria-label="Team capacity" max={item.maxMembers} value={members.length} />
					{members.map((person) => (
						<div className="member-line" key={person.publicId}>
							<Link className="row" to={"/profile/" + person.username}>
								<Avatar person={person} />
								<div className="grow">
									<strong>{person.name}</strong>
									<small>@{person.username}</small>
								</div>
							</Link>
							<span>
								{person === item.owner ? (
									<>
										<Crown />
										Owner
									</>
								) : (
									item.openings.find((role) => role.publicId === person.openingId)?.title ||
									"General member"
								)}
							</span>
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
					{recruiting && (
						<div className="open-spots">
							<div className="row">
								<h2 className="grow">Open roles</h2>
								<Link to={path + "/edit"}>Edit roles</Link>
							</div>
							{vacancies.map((role) => (
								<div key={role.publicId} className="row vacancy">
									<div className="grow">
										<strong>{role.title}</strong>
										<small>
											{role.count || 1} {(role.count || 1) > 1 ? "spots" : "spot"}
											{role.skills?.length
												? " · " + role.skills.map((s) => s.skill.name).join(" · ")
												: ""}
										</small>
									</div>
									<button
										type="button"
										aria-label={"Invite as " + role.title}
										onClick={() => {
											choose(role.publicId);
											recipient.current?.focus({ preventScroll: true });
											recipient.current?.scrollIntoView({ block: "center" });
										}}
									>
										<UserPlus />
										Invite
									</button>
								</div>
							))}
						</div>
					)}
				</section>
				<aside className="team-invite">
					<section>
						<h2 className="row">
							<UserPlus />
							Invite a developer
						</h2>
						{recruiting ? (
							<Invitation
								key={version}
								item={item}
								recipient={recipient}
								roles={vacancies}
								role={active.publicId}
								choose={choose}
							/>
						) : (
							<p>
								{item.status === "COMPLETED" ? (
									"This project is complete."
								) : (
									<>
										The team is full. <Link to={path + "/edit"}>Increase team size</Link> to invite
										more people.
									</>
								)}
							</p>
						)}
					</section>
					<div className="team-inbox">
						<Link to={networkPath(user, "applications/incoming")}>
							<Inbox />
							Review applications
							<ArrowUpRight />
						</Link>
						<Link to={networkPath(user, "invitations/outgoing")}>
							<Send />
							Sent invitations
							<ArrowUpRight />
						</Link>
					</div>
				</aside>
			</div>
			<details className="team-settings">
				<summary>
					Project actions <ChevronDown />
				</summary>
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
			</details>
		</main>
	);
}
