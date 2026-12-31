import Vista from "../components/Vista";
import { GitHubSettings } from "../components/GitHub";
import { GitBranch } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
	UserRound,
	CodeXml,
	KeyRound,
	MonitorSmartphone,
	Trash2,
	Smartphone,
	Monitor,
	LogOut,
} from "lucide-react";
import { useApp } from "../context/app";
import { api, useData } from "../services/api";
import { resolveRows, skillRows } from "../services/skills";
import Skills from "../components/Skills";
import Choice from "../components/Choice";
import ProfileEditor from "../components/ProfileEditor";
import Confirm from "../components/Confirm";
import { Submit, Avatar, Feedback } from "../components/Common";

const sections = [
	["profile", "Profile", UserRound, ProfileEditor],
	["skills", "Skills & goals", CodeXml, Expertise],
	["github", "GitHub", GitBranch, GitHubSettings],
	["security", "Security", KeyRound, Security],
	["devices", "Devices", MonitorSmartphone, Devices],
	["delete", "Delete account", Trash2, Deletion],
];
export default function Settings() {
	const { section } = useParams();
	const navigate = useNavigate();
	const { user } = useApp();
	const [key, title, , Screen] = sections.find(([id]) => id === section) || sections[0];
	const exit = useExit();
	return (
		<main className="settings wrap">
			<aside>
				<Link className="row identity" to={"/profile/" + user.username}>
					<Avatar person={user} />
					<div>
						<h2>{user.name}</h2>
						<small>@{user.username}</small>
					</div>
				</Link>
				<div className="settings-section-picker">
					<Choice
						label="Account section"
						compact
						options={sections.map(([id, label]) => [id, label])}
						value={key}
						onChange={(id) => navigate("/settings/" + id)}
					/>
				</div>
				<div className="settings-tabs">
					{sections.map(([id, label, Icon]) => (
						<Link
							key={id}
							aria-current={id === key ? "page" : undefined}
							to={"/settings/" + id}
						>
							<Icon />
							{label}
						</Link>
					))}
				</div>
				<button
					className="logout"
					onClick={async () => {
						try {
							await api("/auth/logout", "POST");
							exit();
						} catch (e) {
							window.alert(e.message);
						}
					}}
				>
					<LogOut />
					Log out
				</button>
			</aside>
			<section className="settings-body">
				{key !== "profile" && (
					<div className="vista-heading">
						<h1>{title}</h1>
						<Vista icon={key === "github" ? "code" : "key"} />
					</div>
				)}
				<Screen />
			</section>
		</main>
	);
}
function useExit() {
	const { setUser } = useApp(),
		go = useNavigate();
	return (to = "/") => {
		setUser(null);
		go(to, { replace: true });
	};
}
function Expertise() {
	const { user, setUser } = useApp();
	const [skills, update] = useState(() => skillRows(user.skills));
	const [goals, plan] = useState(() => skillRows(user.wantToLearn));
	return (
		<>
			<p>Set your current and target levels to personalize project and developer matches.</p>
			<Submit
				label="Save skills"
				action={async () => {
					const result = await api("/users/me", "PATCH", {
						skills: await resolveRows(skills),
						wantToLearn: await resolveRows(goals),
					});
					setUser(result.user);
					return "Skills and goals saved.";
				}}
			>
				<Skills heading="Current skills" rows={skills} setRows={update} />
				<Skills heading="Learning goals" rows={goals} setRows={plan} />
			</Submit>
		</>
	);
}
function Security() {
	const exit = useExit();
	return (
		<>
			<p>Changing your password signs you out on every device.</p>
			<Submit
				label="Change password"
				action={async ({ currentPassword, newPassword, repeat }) => {
					if (newPassword !== repeat) throw new Error("The new passwords don’t match.");
					await api("/auth/password", "PATCH", { currentPassword, newPassword });
					exit("/login");
				}}
			>
				<label>
					Current password
					<input
						type="password"
						name="currentPassword"
						required
						autoComplete="current-password"
					/>
				</label>
				<label>
					New password
					<input
						type="password"
						name="newPassword"
						required
						minLength={8}
						maxLength={64}
						autoComplete="new-password"
					/>
					<small>Use upper and lowercase letters, a digit and a symbol from !@#$%^&*.</small>
				</label>
				<label>
					Confirm new password
					<input type="password" name="repeat" required autoComplete="new-password" />
				</label>
			</Submit>
		</>
	);
}
function deviceName(agent) {
	const os = ["Android", "iPhone", "iPad", "Windows", "Macintosh", "Linux"].find((key) =>
		agent.includes(key),
	);
	const browser = ["Edg", "Firefox", "Chrome", "Safari"].find((key) => agent.includes(key));
	return (
		[browser === "Edg" ? "Edge" : browser, os === "Macintosh" ? "macOS" : os]
			.filter(Boolean)
			.join(" on ") || "Unknown device"
	);
}
function Devices() {
	const exit = useExit();
	const [version, refresh] = useState(0);
	const result = useData("/sessions", null, version);
	const sessions = result.data?.sessions?.toSorted(
		(a, b) =>
			Number(b.current) - Number(a.current) || new Date(b.createdAt) - new Date(a.createdAt),
	);
	if (!sessions) return <Feedback {...result} />;
	return (
		<>
			<p>Sign out any browser you no longer use or recognize.</p>
			<div className="list">
				{sessions.map((session) => {
					const { deviceInfo, current, publicId, createdAt, expiresAt } = session;
					const Icon = /Mobile|Android|iPhone/.test(deviceInfo) ? Smartphone : Monitor;
					return (
						<div className="row" key={publicId}>
							<Icon />
							<div className="grow">
								<b>{deviceName(deviceInfo)}</b> {current && <strong>· This device</strong>}
								<small>Signed in {new Date(createdAt).toLocaleString()}</small>
								<small>Expires {new Date(expiresAt).toLocaleDateString()}</small>
							</div>
							<Confirm
								trigger="Sign out"
								title={"Sign out of " + deviceName(deviceInfo) + "?"}
								description={
									current
										? "You’ll return to the login page."
										: "This browser will need to log in again."
								}
								action={async () => {
									await api("/sessions/" + publicId, "DELETE");
									if (current) exit("/login");
									else refresh((v) => v + 1);
								}}
							/>
						</div>
					);
				})}
			</div>
			<Confirm
				trigger="Sign out everywhere"
				title="End all sessions?"
				description="This includes the browser you’re using now."
				action={async () => {
					await api("/sessions", "DELETE");
					exit("/login");
				}}
			/>
		</>
	);
}
function Deletion() {
	const { user } = useApp(),
		exit = useExit();
	return (
		<div className="stack">
			<p>
				Deleting your account permanently removes your profile, sessions, connections,
				invitations and memberships.
			</p>
			<div className="note">
				<h2>Your teammates will lose access</h2>
				<p>
					All projects and groups you own will be deleted, including everyone’s messages and
					files in them. Your direct conversations will disappear for both people. Your own
					messages and files in other teams will also be removed.
				</p>
			</div>
			<Confirm
				trigger="Delete account"
				title={"Delete @" + user.username + " and all owned projects?"}
				description="This also deletes shared chat history in your projects, groups and direct conversations. Enter your password to confirm. This cannot be undone."
				action={async (body) => {
					await api("/users/me", "DELETE", body);
					exit();
				}}
			>
				<label>
					Current password
					<input type="password" name="password" required autoComplete="current-password" />
				</label>
			</Confirm>
		</div>
	);
}
