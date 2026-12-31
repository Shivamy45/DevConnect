import { useEffect, useRef, useState } from "react";
import { LogOut, Pencil, UserRound } from "lucide-react";
import { Link } from "react-router-dom";
import { useApp } from "../context/app";
import { api } from "../services/api";
import { Avatar } from "./Common";

export default function AccountMenu({ closeNavigation }) {
	const { user } = useApp();
	const container = useRef(null);
	const trigger = useRef(null);
	const [open, setOpen] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");

	useEffect(() => {
		if (!open) return;
		function outside(event) {
			if (!container.current?.contains(event.target)) setOpen(false);
		}
		document.addEventListener("pointerdown", outside);
		document.addEventListener("focusin", outside);
		return () => {
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("focusin", outside);
		};
	}, [open]);

	async function logout() {
		if (busy) return;
		setBusy(true);
		setError("");
		try {
			await api("/auth/logout", "POST");
			// Clear account-scoped state and sockets before loading public discovery.
			window.location.replace("/");
		} catch (e) {
			setError(e.message);
			setBusy(false);
		}
	}

	return (
		<div
			className="account-menu"
			ref={container}
			onKeyDown={(event) => {
				if (event.key === "Escape" && open) {
					setOpen(false);
					trigger.current.focus();
				}
			}}
		>
			<button
				type="button"
				ref={trigger}
				aria-label="Account menu"
				aria-expanded={open}
				aria-controls={open ? "account-links" : undefined}
				onClick={() => {
					closeNavigation();
					setOpen(!open);
				}}
			>
				<Avatar person={user} />
				<span aria-hidden="true" className="account-hint">Open user menu</span>
			</button>
			{open && (
				<div id="account-links">
					<div className="account-name">
						{user.name}
						<small>@{user.username}</small>
					</div>
					<Link to={"/profile/" + user.username} onClick={() => setOpen(false)}>
						<UserRound /> My profile
					</Link>
					<Link to="/settings" onClick={() => setOpen(false)}>
						<Pencil /> Edit profile
					</Link>
					<button type="button" onClick={logout} disabled={busy}>
						<LogOut /> {busy ? "Logging out…" : "Log out"}
					</button>
					{error && <p role="alert">{error}</p>}
				</div>
			)}
		</div>
	);
}
