import Vista from "./Vista";
import { useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, Pencil } from "lucide-react";
import { api } from "../services/api";
import { useApp } from "../context/app";
import Choice from "./Choice";
import { Submit } from "./Common";
import PhotoEditor from "./PhotoEditor";
import "../styles/profile-editor.css";

const types = [
	["STUDENT", "Student"],
	["PROFESSIONAL", "Professional"],
	["FREELANCER", "Freelancer"],
	["SELF_TAUGHT", "Self-taught"],
];

function Username() {
	const { user, setUser } = useApp();
	const [edit, open] = useState(false);
	const [updated, setUpdated] = useState(false);
	return (
		<section className="handle-editor">
			<div className="row">
				<div className="grow">
					<h2>Username</h2>
					<p>@{user.username}</p>
				</div>
				<button
					aria-expanded={edit}
					onClick={() => {
						open(!edit);
						setUpdated(false);
					}}
				>
					{edit ? (
						"Cancel"
					) : (
						<>
							<Pencil />
							Change
						</>
					)}
				</button>
			</div>
			{edit && (
				<Submit
					label="Update username"
					action={async (body) => {
						const result = await api("/users/me/username", "PATCH", body);
						setUser((previous) => ({ ...previous, ...result.user }));
						setUpdated(true);
						open(false);
					}}
				>
					<label>
						New username
						<input
							name="username"
							required
							minLength={3}
							maxLength={20}
							defaultValue={user.username}
							pattern="[a-z0-9_\-]+"
							autoCapitalize="none"
							spellCheck={false}
						/>
						<small>
							Use 3–20 lowercase letters, numbers, underscores or hyphens. Changing your
							username updates your profile URL. You can change it once every 30 days.
						</small>
					</label>
				</Submit>
			)}
			{updated && <p role="status">Username updated.</p>}
		</section>
	);
}
export default function ProfileEditor() {
	const { user, setUser } = useApp();
	const [name, setName] = useState(user.name);
	const [bio, setBio] = useState(user.bio || "");
	const [type, select] = useState(user.developerType || "STUDENT");
	const [notice, set] = useState(null);
	const [busy, wait] = useState(false);
	const dirty =
		name !== user.name ||
		bio !== (user.bio || "") ||
		type !== (user.developerType || "STUDENT");
	function reset() {
		setName(user.name);
		setBio(user.bio || "");
		select(user.developerType || "STUDENT");
		set(null);
	}
	async function save(e) {
		e.preventDefault();
		if (!dirty || busy) return;
		wait(true);
		set(null);
		try {
			const { user: saved } = await api("/users/me", "PATCH", {
				name,
				bio,
				developerType: type,
			});
			setUser((previous) => ({
				...previous,
				name: saved.name,
				bio: saved.bio,
				developerType: saved.developerType,
			}));
			setName(saved.name);
			setBio(saved.bio || "");
			select(saved.developerType);
			set({ message: "Changes saved." });
		} catch (e) {
			set({ error: e.message });
		} finally {
			wait(false);
		}
	}
	return (
		<div className="profile-editor">
			<div className="editor-heading row">
				<h1 className="grow">Edit profile</h1>
				<Vista />
				<Link to={"/profile/" + user.username}>
					View profile <ArrowUpRight />
				</Link>
			</div>
			<div className="editor-split">
				<PhotoEditor />
				<div className="profile-fields">
					<form className="stack" onSubmit={save} onChange={() => set(null)}>
						<fieldset disabled={busy} className="stack">
							<label>
								Display name
								<input
									required
									name="name"
									minLength={3}
									maxLength={50}
									autoComplete="name"
									value={name}
									onChange={(e) => setName(e.target.value)}
								/>
							</label>
							<Choice
								label="Developer type"
								value={type}
								onChange={(v) => {
									select(v);
									set(null);
								}}
								options={types}
							/>
							<label>
								<span className="row">
									<span className="grow">Bio</span>
									<small>{bio.length} / 300</small>
								</span>
								<textarea
									name="bio"
									rows={4}
									maxLength={300}
									placeholder="What are you building or learning?"
									value={bio}
									onChange={(e) => setBio(e.target.value)}
								/>
							</label>
						</fieldset>
						<div className="editor-actions row">
							<button className="primary" disabled={!dirty || busy}>
								{busy ? "Saving…" : "Save changes"}
							</button>
							{dirty && (
								<button type="button" disabled={busy} onClick={reset}>
									Discard
								</button>
							)}
							{notice?.message && <small role="status">{notice.message}</small>}
							{notice?.error && <p role="alert">{notice.error}</p>}
						</div>
					</form>
					<Username />
				</div>
			</div>
		</div>
	);
}
