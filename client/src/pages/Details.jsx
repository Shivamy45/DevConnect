import { networkPath } from "../utils/network";
import Portfolio from "../components/Portfolio";
import SkillPicker from "../components/SkillPicker";
import Relationship from "../components/Relationship";
import { ArrowUpRight, ArrowLeft, Globe2, LockKeyhole, Minus, Plus } from "lucide-react";
import "../styles/project.css";
import { RoleEditor } from "./Team";
import { skillRows, resolveRows } from "../services/skills";
import Choice from "../components/Choice";
import Confirm from "../components/Confirm";
import { useState, useEffect } from "react";
import { Link, useParams, useNavigate, useLocation } from "react-router-dom";
import { api, useData, samples } from "../services/api";
import { useApp } from "../context/app";
import { Submit, Feedback, Avatar, Save, Mark, Status, Tags } from "../components/Common";

function useRecord(type, id) {
	const [demo, set] = useState();
	const isDemo = samples && id.startsWith("demo-");
	const result = useData(isDemo ? null : "/" + type + "/" + encodeURIComponent(id));
	const check = !!isDemo;
	useEffect(() => {
		if (!check) return;
		samples().then((data) =>
			set(data[type].find((x) => x.publicId === id || x.username === id) || null),
		);
	}, [check, id, type]);
	return {
		item: result.data?.[type === "projects" ? "project" : "user"] || demo,
		loading: result.loading || (check && demo === undefined),
		error: result.error,
	};
}
function Login() {
	const location = useLocation();
	return (
		<Link className="button primary" to="/login" state={{ from: location.pathname }}>
			Log in to continue
		</Link>
	);
}
export function Profile() {
	const { username } = useParams(),
		{ user } = useApp();
	const result = useRecord("users", username),
		item = result.item;
	if (!item) return <Feedback {...result}>Developer unavailable</Feedback>;
	return (
		<main className="wrap section profile-layout">
			<aside className="stack">
				<Avatar person={item} />
				<div>
					<div className="row">
						<h1 className="grow">{item.name}</h1>
						<Save item={item} />
					</div>
					<small>@{item.username}</small>
				</div>
				{item.bio && <p>{item.bio}</p>}
				{import.meta.env.DEV && item.sample ? (
					<small>Sample developer · Local preview</small>
				) : user?.publicId === item.publicId ? (
					<Link className="button" to="/settings">
						Edit profile
					</Link>
				) : !user ? (
					<Login />
				) : (
					<Relationship person={item} />
				)}

				{item.developerType && (
					<small>{item.developerType.toLowerCase().replace("_", " ")}</small>
				)}
				{item.education?.college && <p>{item.education.college}</p>}
				{item.externalLinks?.map(
					(l) =>
						/^https?:\/\//i.test(l.url) && (
							<a key={l.url} href={l.url} target="_blank" rel="noreferrer">
								{l.name || l.url}
							</a>
						),
				)}
				{!!item.skills?.length && (
					<>
						<h2>Skills</h2>
						<Tags item={item} />
					</>
				)}
				{!!item.wantToLearn?.length && (
					<>
						<h2>Learning goals</h2>
						<Tags item={{ skills: item.wantToLearn }} />
					</>
				)}
			</aside>
			<Portfolio person={item} />
		</main>
	);
}
function PublicRepository({ id }) {
	const { data } = useData("/github/public/" + id);
	if (!data?.fullName) return null;
	return data.demo ? (
		<small>Sample repository · {data.fullName}</small>
	) : (
		<a
			className="button repository-url"
			href={"https://github.com/" + data.fullName}
			target="_blank"
			rel="noreferrer"
		>
			GitHub · {data.fullName}
		</a>
	);
}
function BoardSummary({ id }) {
	const data = useData("/work/" + id);
	if (!data.data) return <Feedback {...data} kind="rows" />;
	const { tasks, milestones } = data.data;
	const assigned = tasks.filter((t) => t.status === "done").length;
	return (
		<div className="stack summary">
			<h2>Workspace</h2>
			<div className="completion row">
				<progress max={tasks.length || 1} value={assigned} aria-label="Tasks completed" />
				<small>
					{assigned} of {tasks.length} done
				</small>
			</div>
			<div className="row">
				<Link className="button" to={"/projects/" + id + "/board?view=milestones"}>
					Milestones ({milestones.length})
				</Link>
				<Link className="button" to={"/projects/" + id + "/board?view=repository"}>
					Repository
				</Link>
				<Link className="button" to={"/messages/" + id}>
					Team chat
				</Link>
			</div>
		</div>
	);
}
export function Project() {
	const [selection, choose] = useState(null);
	const { id } = useParams(),
		{ user } = useApp(),
		go = useNavigate();
	const result = useRecord("projects", id),
		item = result.item;
	if (!item) return <Feedback {...result}>Project unavailable</Feedback>;
	const owner = user && item.owner?.publicId === user.publicId;
	const joined = owner || item.members?.some((m) => m.publicId === user?.publicId);
	const openings = item.openings.filter((o) => !o.filled);
	const team = [item.owner, ...item.members].filter(Boolean);
	const general = item.maxMembers - team.length - openings.length;
	const roles =
		general > 0
			? [...openings, { publicId: "general", title: "General member", seats: general }]
			: openings;
	const recruiting = item.status === "OPEN" && roles.length > 0;
	const canApply = recruiting && !joined && user && !item.sample;
	const selected = roles.find((role) => role.publicId === selection) || roles[0];
	return (
		<main className="wrap section project-layout">
			<div className="row project-title">
				<Mark item={item} />
				<div className="grow">
					<h1>{item.title}</h1>
					<div className="row">
						<Status item={item} />
						{item.createdAt && (
							<small>
								Created{" "}
								<time dateTime={item.createdAt}>
									{new Date(item.createdAt).toLocaleDateString(undefined, {
										year: "numeric",
										month: "short",
										day: "numeric",
									})}
								</time>
							</small>
						)}
					</div>
				</div>
				<Save item={item} />
			</div>
			<div className="project-split">
				<section className="project-overview">
					<div>
						<h2>About the project</h2>
						<p className="copy">{item.description}</p>
						{!!item.requiredSkills?.length && (
							<>
								<h3>Skills and tools</h3>
								<Tags item={item} />
							</>
						)}
						<div className="project-links">
							{item.externalLinks?.map(
								(link) =>
									/^https?:\/\//i.test(link.url) && (
										<a
											className="row"
											key={link.url}
											href={link.url}
											rel="noreferrer"
											target="_blank"
										>
											{link.name}
											<ArrowUpRight />
										</a>
									),
							)}
							{!item.sample && !joined && <PublicRepository id={id} />}
						</div>
					</div>
					{!item.sample && joined && <BoardSummary id={id} />}
					{recruiting && (
						<fieldset className="project-roles">
							<legend>{canApply ? "Choose a role" : "Open roles"}</legend>
							{roles.map((role) => (
								<label key={role.publicId || role.title}>
									{canApply && (
										<input
											type="radio"
											name="project-role"
											value={role.publicId}
											checked={selected === role}
											onChange={() => choose(role.publicId)}
										/>
									)}
									<span className="grow">
										<strong>{role.title}</strong>
										{role.seats ? (
											<small>Contribute across the project without a specific role.</small>
										) : (
											role.skills?.map(({ skill, level, weight }) => (
												<span className="role-skill" key={skill.publicId || skill.name}>
													<span>{skill.name}</span>
													<span>{level.toLowerCase()}</span>
													<small title="How much this skill counts toward matching">
														Match weight {weight}/5
													</small>
												</span>
											))
										)}
									</span>
									<small>
										{role.seats || 1} {(role.seats || 1) > 1 ? "spots" : "spot"}
									</small>
								</label>
							))}
						</fieldset>
					)}
				</section>
				<aside className="stack">
					<div className="team-roster">
						<div className="row">
							<h2 className="grow">Team</h2>
							<small>
								{team.length} of {item.maxMembers} members
							</small>
						</div>
						<progress aria-label="Team capacity" value={team.length} max={item.maxMembers} />
						{team.map((person) => (
							<Link
								className="row"
								key={person.publicId}
								to={"/profile/" + (person.sample ? person.publicId : person.username)}
							>
								<Avatar person={person} />
								<div className="grow">
									<strong>{person.name}</strong>
									<small>
										{person === item.owner
											? "Project owner"
											: item.openings.find((o) => o.publicId === person.openingId)?.title ||
												"Member"}
									</small>
								</div>
								<ArrowUpRight />
							</Link>
						))}
					</div>
					{import.meta.env.DEV && item.sample ? (
						<small>Sample project · Applications are disabled in this preview.</small>
					) : joined ? (
						<>
							<Link className="primary button" to={"/projects/" + id + "/board"}>
								Open board
							</Link>
							{owner ? (
								<div className="row actions">
									<Link className="button" to={"/projects/" + id + "/team"}>
										Manage team
									</Link>
									<Link to={"/projects/" + id + "/edit"}>Edit project</Link>
								</div>
							) : (
								item.status !== "COMPLETED" && (
									<Confirm
										trigger="Leave project"
										title={"Leave " + item.title + "?"}
										description="You’ll lose access to the workspace and its chat."
										action={async () => {
											await api("/projects/" + id + "/members/me", "DELETE");
											go("/projects");
										}}
									/>
								)
							)}
						</>
					) : (
						recruiting &&
						(!user ? (
							<Login />
						) : (
							<Submit
								label="Apply to join"
								action={async ({ message, openingId }) => {
									await api("/collaboration-requests/apply", "POST", {
										projectPublicId: id,
										message,
										openingId: openingId === "general" ? undefined : openingId,
									});
									go(networkPath(user, "applications/outgoing"));
								}}
							>
								<h2>Join the team</h2>
								<input name="openingId" type="hidden" value={selected.publicId} />
								<p className="chosen-role">
									Applying as <strong>{selected.title}</strong>
								</p>
								<label>
									Note to the team
									<textarea
										maxLength="500"
										name="message"
										placeholder="What would you like to work on?"
									/>
								</label>
							</Submit>
						))
					)}
				</aside>
			</div>
		</main>
	);
}
export function Editor() {
	const { id } = useParams(),
		{ user } = useApp();
	const result = useData(id ? "/projects/" + id : null);
	const item = result.data?.project;
	if (id && !item) return <Feedback {...result} />;
	if (item && item.owner.publicId !== user.publicId)
		return <Feedback>Only the owner can edit this project.</Feedback>;
	return <ProjectForm key={id || "create"} item={item} />;
}
function ProjectForm({ item }) {
	const id = item?.publicId,
		go = useNavigate();
	const complete = item?.status === "COMPLETED";
	const { user } = useApp();
	const [title, nameProject] = useState(item?.title || "");
	const [description, describe] = useState(item?.description || "");
	const [skills, setSkills] = useState(item?.requiredSkills || []);
	const [size, resize] = useState(item?.maxMembers || 4);
	const [roles, setRoles] = useState(
		() => item?.openings.map((o) => ({ ...o, key: o.publicId, skills: skillRows(o.skills) })) || [],
	);
	const available = Number(size) - 1 - (item?.members.filter((m) => !m.openingId).length || 0);
	const [visibility, changeVisibility] = useState(item?.visibility || "PUBLIC");
	const people = 1 + (item?.members.length || 0);
	const reserved = roles.filter((role) => !role.filled).length;
	const general = Number(size) - people - reserved;
	const back = id ? "/projects/" + id : "/projects";
	const limitsInvalid = !complete && general < 0;
	return (
		<main className="wrap section project-form">
			<div className="project-heading row">
				<h1 className="grow">{id ? "Edit project" : "New project"}</h1>
				<Link className="row" to={back}>
					<ArrowLeft />
					{id ? "Back to project" : "My projects"}
				</Link>
			</div>
			<Submit
				className="project-editor"
				label={id ? "Save changes" : "Create project"}
				disabled={limitsInvalid}
				renderActions={(actions) => (
					<aside className="project-preview" aria-label="Project preview">
						<div className="row">
							<h2 className="grow">Live preview</h2>
							<span className="row access-label">
								{visibility === "PUBLIC" ? <Globe2 /> : <LockKeyhole />}
								{visibility.toLowerCase()}
							</span>
						</div>
						<article className="card">
							<div className="row">
								<Mark item={{ title: title.trim() }} />
								<div className="grow">
									<h2>{title.trim() || "Project name"}</h2>
									<small>by @{user.username}</small>
								</div>
							</div>
							<p>{description.trim() || "Your project description will appear here."}</p>
							<Tags item={{ requiredSkills: skills }} />
							<footer>
								<Status
									item={{
										status: complete ? "COMPLETED" : Number(size) > people ? "OPEN" : "IN_PROGRESS",
									}}
								/>
								<span>
									{people} of {size || "—"} members
								</span>
							</footer>
						</article>
						{!complete && (
							<div className="capacity">
								<h3>Team allocation</h3>
								{limitsInvalid ? (
									<p role="alert">
										You need at least {people + reserved} spots for this team. Increase the team
										size or remove an unfilled role.
									</p>
								) : (
									<>
										<div className="capacity-track" aria-hidden="true">
											{[people, reserved, general].map((count, i) => (
												<span key={i} style={{ flex: count }} />
											))}
										</div>
										<dl>
											{["Members", "Reserved for roles", "General spots"].map((name, i) => (
												<div key={name}>
													<dt>{name}</dt>
													<dd>{[people, reserved, general][i]}</dd>
												</div>
											))}
										</dl>
									</>
								)}
							</div>
						)}
						<div className="project-actions">
							{actions}
							<Link className="button" to={back}>
								Cancel
							</Link>
						</div>
					</aside>
				)}
				action={async ({ skillQuery, ...body }) => {
					if (!complete) {
						body.maxMembers = Number(size);
						if (skillQuery) throw new Error("Choose a catalog skill or clear the search.");
						body.requiredSkills = skills.map((s) => s.publicId);
						body.openings = [];
						for (const role of roles)
							body.openings.push({
								publicId: role.publicId,
								title: role.title,
								skills: await resolveRows(role.skills, true),
							});
					}
					const data = await api(id ? "/projects/" + id : "/projects", id ? "PATCH" : "POST", body);
					go("/projects/" + data.project.publicId);
				}}
			>
				<div className="project-inputs">
					<section className="stack">
						<h2>Project details</h2>
						<div className="editor-identity">
							<label>
								Project name
								<input
									name="title"
									required
									minLength="3"
									maxLength="40"
									value={title}
									onChange={(e) => nameProject(e.target.value)}
									placeholder="Give your project a name"
								/>
							</label>
							<Choice
								label="Visibility"
								name="visibility"
								value={visibility}
								onChange={changeVisibility}
								options={[
									["PUBLIC", "Public"],
									["PRIVATE", "Private"],
									["UNLISTED", "Unlisted (owner only)"],
								]}
							/>
						</div>
						<label>
							<span className="row">
								<span className="grow">Description</span>
								<small>{description.length} / 500</small>
							</span>
							<textarea
								name="description"
								placeholder="What are you building, and where could a teammate help?"
								maxLength="500"
								value={description}
								onChange={(e) => describe(e.target.value)}
							/>
						</label>
						{!complete && <SkillPicker skills={skills} setSkills={setSkills} />}
					</section>
					{complete ? (
						<p>
							This project is complete. You can still update its name, description and visibility.
						</p>
					) : (
						<section className="editor-team">
							<div className="row">
								<div className="grow">
									<h2>Team size</h2>
									<p>Include yourself and anyone already on the team.</p>
								</div>
								<div className="size-control">
									<button
										type="button"
										aria-label="Decrease team size"
										disabled={Number(size) <= people}
										onClick={() => resize(Number(size) - 1)}
									>
										<Minus />
									</button>
									<input
										aria-label="Team size including you"
										type="number"
										min={people}
										max="100"
										required
										value={size}
										onChange={(e) => resize(e.target.value)}
									/>
									<button
										type="button"
										aria-label="Increase team size"
										disabled={Number(size) >= 100}
										onClick={() => resize(Number(size) + 1)}
									>
										<Plus />
									</button>
								</div>
							</div>
							<RoleEditor rows={roles} setRows={setRoles} available={available} />
							{item && (
								<small>
									Removing a role cancels its pending requests. A full team closes all other
									requests.
								</small>
							)}
						</section>
					)}
				</div>
			</Submit>
		</main>
	);
}
