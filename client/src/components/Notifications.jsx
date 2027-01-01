import { networkPath } from "../utils/network";
import { useEffect, useRef, useState } from "react";
import { Bell, Check, X } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { useApp } from "../context/app";
import { api, useData } from "../services/api";
import { Avatar, Feedback, Pager, Time } from "./Common";
import "../styles/notifications.css";

function destination(item, user) {
	if (item.conversationPublicId) return "/messages/" + item.conversationPublicId;
	switch (item.type) {
		case "APPLICATION_RECEIVED":
			return networkPath(user, "applications/incoming");
		case "INVITATION_RECEIVED":
			return networkPath(user, "invitations/incoming");
		case "CONNECTION_REQUEST":
			return networkPath(user, "incoming");
		case "MESSAGE":
			return item.project ? "/messages/" + item.project.publicId : "/messages";
		default:
			return item.project ? "/projects/" + item.project.publicId : networkPath(user);
	}
}

function sentItem(request) {
	const { publicId, type, receiver, project, createdAt } = request;
	const label = {
		CONNECTION: "Connection request",
		APPLICATION: "Application",
		INVITATION: "Invitation",
	}[type];
	return {
		publicId,
		createdAt,
		project,
		actor: receiver,
		isRead: true,
		message: [label + " to " + (receiver?.name || "Deleted user"), project?.title]
			.filter(Boolean)
			.join(" · "),
		connectionPublicId: type === "CONNECTION" ? publicId : undefined,
		requestPublicId: type === "CONNECTION" ? undefined : publicId,
		requestStatus: "pending",
		cancelLabel: "Cancel " + label.toLowerCase(),
	};
}

function Inbox({ close, initial }) {
	const { user, socket, count, notify } = useApp();
	const [tab, filter] = useState(initial.get("unread") === "true" ? "Unread" : "All");
	const unread = tab === "Unread";
	const sent = tab === "Sent";
	const [page, go] = useState(Number(initial.get("page")) || 1);
	const [version, reload] = useState(0);
	const [busy, setBusy] = useState(false);
	const [error, fail] = useState("");
	const {
		data,
		loading,
		error: loadError,
	} = useData(
		sent
			? `/notifications/sent?limit=10&page=${page}`
			: `/notifications?limit=10&page=${page}&unread=${unread}`,
		null,
		version,
	);
	const rows = sent ? (data?.requests ?? []).map(sentItem) : (data?.notifications ?? []);
	const remaining = data?.unreadCount ?? count;

	useEffect(() => {
		if (data && !loading && !sent) notify(data.unreadCount);
	}, [data, loading, notify, sent]);

	useEffect(() => {
		const sync = () => reload((v) => v + 1);
		socket?.on("notifications:updated", sync).on("connect", sync);
		return () => socket?.off("notifications:updated", sync).off("connect", sync);
	}, [socket]);

	async function decide(item, action) {
		const path = item.connectionPublicId
			? "/connections/" + item.connectionPublicId
			: "/collaboration-requests/" + item.requestPublicId;
		setBusy(true);
		fail("");
		try {
			// The decision endpoint marks the alert read in the same transaction.
			await api(path + "/" + action, "PATCH");
			if ((unread || sent) && rows.length === 1 && page > 1) go(page - 1);
		} catch (e) {
			fail(e.message);
		} finally {
			reload((v) => v + 1);
			setBusy(false);
		}
	}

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
				{["All", "Unread", "Sent"].map((value) => (
					<button
						key={value}
						aria-pressed={tab === value}
						onClick={() => {
							fail("");
							filter(value);
							go(1);
						}}
					>
						{value === "Unread" ? "Unread " + remaining : value}
					</button>
				))}
				{!sent && remaining > 0 && (
					<button disabled={busy} onClick={() => mark()}>
						Mark all read
					</button>
				)}
			</div>
			{error && <p role="alert">{error}</p>}
			<div className="inbox-feed" key={page + ":" + tab}>
				{loadError ? (
					<div role="alert">
						{loadError.message} <button onClick={() => reload((v) => v + 1)}>Retry</button>
					</div>
				) : rows.length ? (
					rows.map((item) => (
						<div className="inbox-item" key={item.publicId} data-unread={!item.isRead}>
							<Link
								to={sent && !item.project ? networkPath(user, "outgoing") : destination(item, user)}
								onClick={() => {
									if (!item.isRead) mark(item.publicId);
									close();
								}}
							>
								<Avatar person={item.actor} />
								<span>
									{item.message}
									{item.requestMessage && (
										<span className="request-message">{item.requestMessage}</span>
									)}
									<Time date={item.createdAt} />
									{item.requestStatus && item.requestStatus !== "pending" && (
										<small className="decision">{item.requestStatus}</small>
									)}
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
							{item.requestStatus === "pending" && (
								<div className="inbox-actions">
									{sent ? (
										<button disabled={busy || loading} onClick={() => decide(item, "cancel")}>
											{item.cancelLabel}
										</button>
									) : (
										<>
											<button
												className="primary"
												disabled={busy || loading}
												onClick={() => decide(item, "accept")}
											>
												Accept
											</button>
											<button disabled={busy || loading} onClick={() => decide(item, "reject")}>
												Reject
											</button>
										</>
									)}
								</div>
							)}
						</div>
					))
				) : (
					<Feedback loading={loading} kind="rows">
						{sent
							? "No pending sent requests."
							: unread
								? "No unread notifications."
								: "No notifications yet."}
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
