import { useEffect, useRef, useState } from "react";
import { Bell, Check, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useApp } from "../context/app";
import { api, useData } from "../services/api";
import { Avatar, Feedback, Pager, Time } from "./Common";
import "../styles/notifications.css";

function destination(item) {
	if (item.conversationPublicId) return "/messages/" + item.conversationPublicId;
	switch (item.type) {
		case "APPLICATION_RECEIVED":
			return "/network?view=applications/incoming";
		case "INVITATION_RECEIVED":
			return "/network?view=invitations/incoming";
		case "CONNECTION_REQUEST":
			return "/network?view=incoming";
		case "MESSAGE":
			return item.project ? "/messages/" + item.project.publicId : "/messages";
		default:
			return item.project ? "/projects/" + item.project.publicId : "/network";
	}
}

function Inbox({ close, initial }) {
	const { socket, count, notify } = useApp();
	const [unread, filter] = useState(initial.get("unread") === "true");
	const [page, go] = useState(Number(initial.get("page")) || 1);
	const [version, reload] = useState(0);
	const [busy, setBusy] = useState(false);
	const [error, fail] = useState("");
	const {
		data,
		loading,
		error: loadError,
	} = useData(`/notifications?limit=10&page=${page}&unread=${unread}`, null, version);
	const rows = data?.notifications ?? [];
	const remaining = data?.unreadCount ?? count;

	useEffect(() => {
		const sync = () => reload((v) => v + 1);
		socket?.on("notifications:updated", sync).on("connect", sync);
		return () => socket?.off("notifications:updated", sync).off("connect", sync);
	}, [socket]);

	async function mark(id) {
		setBusy(true);
		fail("");
		try {
			const result = await api("/notifications/" + (id ? id + "/read" : "read-all"), "PATCH");
			notify(result.unreadCount);
			if (unread && (!id || rows.length === 1)) go(1);
			reload((v) => v + 1);
		} catch (e) {
			fail(e.message);
		} finally {
			setBusy(false);
		}
	}

	return (
		<section id="inbox" aria-label="Notifications">
			<div className="row">
				<h2 className="grow">Notifications</h2>
				<button className="icon" aria-label="Close notifications" onClick={close}>
					<X />
				</button>
			</div>
			<div className="row" role="group" aria-label="Show notifications">
				{[false, true].map((value) => (
					<button
						key={String(value)}
						aria-pressed={unread === value}
						onClick={() => {
							filter(value);
							go(1);
						}}
					>
						{value ? "Unread " + remaining : "All"}
					</button>
				))}
				{remaining > 0 && (
					<button disabled={busy} onClick={() => mark()}>
						Mark all read
					</button>
				)}
			</div>
			{error && <p role="alert">{error}</p>}
			<div className="inbox-feed" key={page + ":" + unread}>
				{loadError ? (
					<div role="alert">
						{loadError.message} <button onClick={() => reload((v) => v + 1)}>Retry</button>
					</div>
				) : rows.length ? (
					rows.map((item) => (
						<div className="inbox-item" key={item.publicId} data-unread={!item.isRead}>
							<Link to={destination(item)} onClick={close}>
								<Avatar person={item.actor} />
								<span>
									{item.message}
									<Time date={item.createdAt} />
								</span>
							</Link>
							{!item.isRead && (
								<button
									className="icon"
									title="Mark read"
									aria-label={"Mark read: " + item.message}
									disabled={busy}
									onClick={() => mark(item.publicId)}
								>
									<Check />
								</button>
							)}
						</div>
					))
				) : (
					<Feedback loading={loading} kind="rows">
						{unread ? "No unread notifications." : "No notifications yet."}
					</Feedback>
				)}
				<Pager pagination={data?.pagination} change={go} />
			</div>
		</section>
	);
}

export default function Notifications() {
	const { count } = useApp();
	const { state } = useLocation();
	const [open, show] = useState(state?.inbox != null);
	const container = useRef(null);
	const trigger = useRef(null);
	function close() {
		show(false);
		trigger.current.focus({ preventScroll: true });
	}
	useEffect(() => {
		if (!open) return;
		function outside(event) {
			if (!container.current.contains(event.target)) show(false);
		}
		document.addEventListener("pointerdown", outside);
		document.addEventListener("focusin", outside);
		return () => {
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("focusin", outside);
		};
	}, [open]);

	return (
		<div
			ref={container}
			className="notification-menu"
			onKeyDown={(e) => {
				if (open && e.key === "Escape") close();
			}}
		>
			<button
				ref={trigger}
				aria-label={`Notifications, ${count} unread`}
				className="icon"
				aria-expanded={open}
				aria-controls={open ? "inbox" : undefined}
				onClick={() => show(!open)}
			>
				<Bell />
				{count > 0 && <b>{count > 99 ? "99+" : count}</b>}
			</button>
			{open && <Inbox close={close} initial={new URLSearchParams(state?.inbox)} />}
		</div>
	);
}
