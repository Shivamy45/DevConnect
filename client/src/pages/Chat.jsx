import Vista from "../components/Vista";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
	ArrowLeft,
	Check,
	ChevronDown,
	FileText,
	FolderKanban,
	MessageCircle,
	Paperclip,
	Search,
	Send,
	SquarePen,
	Users,
	X,
} from "lucide-react";
import { api, useData } from "../services/api";
import { useApp } from "../context/app";
import { Avatar, Feedback, Pager } from "../components/Common";
import Skeleton from "../components/Skeleton";
import "../styles/chat.css";

const time = (date) =>
	new Date(date).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
const day = (date) =>
	new Date(date).toDateString() === new Date().toDateString()
		? "Today"
		: new Date(date).toLocaleDateString([], {
				month: "short",
				day: "numeric",
				year: "numeric",
			});
function Face({ room }) {
	return room.peer ? (
		<Avatar person={room.peer} />
	) : (
		<span className={"room-icon " + room.kind}>
			{room.kind === "group" ? <Users /> : <FolderKanban />}
		</span>
	);
}
function NewChat({ close }) {
	const { user } = useApp(),
		go = useNavigate();
	const [page, setPage] = useState(1);
	const [group, mode] = useState(false);
	const [selected, pick] = useState([]);
	const [title, name] = useState("");
	const [error, fail] = useState("");
	const [busy, wait] = useState(false);
	const result = useData("/connections?limit=50&page=" + page);
	async function start(ids) {
		if (busy) return;
		wait(true);
		try {
			const { conversation } = await api("/conversations", "POST", {
				kind: group ? "group" : "direct",
				participants: ids,
				title: group ? title.trim() : undefined,
			});
			close();
			go("/messages/" + conversation.publicId);
		} catch (e) {
			fail(e.message);
		} finally {
			wait(false);
		}
	}
	return (
		<div className="contacts">
			<div className="row">
				<button className="icon" aria-label="Back to chats" onClick={close}>
					<ArrowLeft />
				</button>
				<h2>{group ? "New group" : "New chat"}</h2>
				<Vista layout="mini" icon={group ? "heart" : "chat"} />
			</div>
			<button
				onClick={() => {
					mode(!group);
					fail("");
				}}
			>
				{group ? <MessageCircle /> : <Users />}
				{group ? "Switch to direct chat" : "New group"}
			</button>
			{group && (
				<>
					<label>
						Group name
						<input
							maxLength={64}
							placeholder="Name your group"
							value={title}
							onChange={(e) => name(e.target.value)}
						/>
					</label>
					<small>Choose 2 to 49 connections · {selected.length} selected</small>
				</>
			)}
			{error && <p role="alert">{error}</p>}
			<div className="chat-scroll">
				{!result.data?.connections.length ? (
					<Feedback {...result} kind="rows">
						Add people to your <Link to="/network">network</Link> to start a chat.
					</Feedback>
				) : (
					result.data.connections.map((link) => {
						const p = link.sender.publicId === user.publicId ? link.receiver : link.sender;
						const on = selected.includes(p.publicId);
						return (
							<button
								className="contact"
								disabled={busy || (group && !on && selected.length === 49)}
								aria-pressed={group ? on : undefined}
								key={p.publicId}
								onClick={() =>
									group
										? pick(
												on
													? selected.filter((x) => x !== p.publicId)
													: [...selected, p.publicId],
											)
										: start([p.publicId])
								}
							>
								<Avatar person={p} />
								<span className="grow">
									{p.name}
									<small>@{p.username}</small>
								</span>
								{group && on && <Check />}
							</button>
						);
					})
				)}
				<Pager pagination={result.data?.pagination} change={setPage} />
			</div>
			{group && (
				<button
					className="primary"
					disabled={busy || !title.trim() || selected.length < 2}
					onClick={() => start(selected)}
				>
					Create group
				</button>
			)}
		</div>
	);
}
function Sidebar({ id, version, creating, setCreating }) {
	const [q, search] = useState("");
	const [mode, setMode] = useState("all");
	const [page, setPage] = useState(1);
	const data = useData("/conversations?limit=50&page=" + page, null, version);
	const rows = data.data?.conversations.filter(
		(r) =>
			(mode === "all" ||
				(mode === "unread" && r.unreadCount) ||
				(mode === "groups" && r.kind !== "direct") ||
				mode === r.kind) &&
			r.title.toLowerCase().includes(q.toLowerCase()),
	);
	if (creating) return <NewChat close={() => setCreating(false)} />;
	return (
		<>
			<div className="chat-tools">
				<div className="row">
					<h1 className="grow">Messages</h1>
					<Vista layout="mini" icon={mode === "groups" ? "heart" : "mail"} />
					<button
						className="icon"
						title="New chat"
						aria-label="New chat"
						onClick={() => setCreating(true)}
					>
						<SquarePen />
					</button>
				</div>
				<label className="row">
					<Search />
					<input
						type="search"
						value={q}
						placeholder="Search chats"
						aria-label="Search chats"
						onChange={(e) => search(e.target.value)}
					/>
				</label>
				<div className="switches">
					{[
						["all", "All"],
						["unread", "Unread"],
						["direct", "Direct"],
						["groups", "Groups"],
					].map(([key, label]) => (
						<button key={key} aria-pressed={mode === key} onClick={() => setMode(key)}>
							{label}
						</button>
					))}
				</div>
			</div>
			<div className="chat-scroll">
				{!rows?.length ? (
					<Feedback loading={!data.data && data.loading} kind="rows" error={data.error}>
						{q || mode !== "all" ? "No chats match this filter." : "No conversations yet."}
					</Feedback>
				) : (
					rows.map((r) => (
						<Link
							key={r.publicId}
							className="contact"
							aria-current={id === r.publicId ? "page" : undefined}
							to={"/messages/" + r.publicId}
						>
							<Face room={r} />
							<span className="grow">
								<b>{r.title}</b>
								<small>
									{r.preview ||
										{ direct: "Direct chat", group: "Group chat", project: "Project chat" }[
											r.kind
										]}
								</small>
							</span>
							<span className="chat-stamp">
								{r.lastMessageAt && (
									<time>
										{day(r.lastMessageAt) === "Today"
											? time(r.lastMessageAt)
											: day(r.lastMessageAt)}
									</time>
								)}
								{r.unreadCount > 0 && <strong>{r.unreadCount}</strong>}
							</span>
						</Link>
					))
				)}
				<Pager pagination={data.data?.pagination} change={setPage} />
			</div>
		</>
	);
}
function Composer({ path, onSent }) {
	const [file, setFile] = useState(null);
	const [busy, setBusy] = useState(false);
	const [draft, write] = useState("");
	const [error, fail] = useState("");
	const token = useRef(null);
	const input = useRef(null);
	async function send(e) {
		e.preventDefault();
		if (busy || (!draft.trim() && !file)) return;
		if (file?.size > 2097152 || file?.size === 0) {
			fail("Attach a nonempty file up to 2 MiB.");
			return;
		}
		setBusy(true);
		fail("");
		token.current ??= crypto.randomUUID();
		const body = { content: draft.trim(), clientMessageId: token.current };
		const form = new FormData();
		if (file) {
			form.set("attachment", file);
			for (const [key, value] of Object.entries(body)) form.set(key, value);
		}
		try {
			await api(path + "/messages", "POST", file ? form : body);
			token.current = null;
			write("");
			setFile(null);
			onSent();
		} catch (e) {
			fail(e.message);
		} finally {
			setBusy(false);
			requestAnimationFrame(() => input.current?.focus());
		}
	}
	return (
		<form className="composer" onSubmit={send}>
			{error && <p role="alert">{error}</p>}
			{file && (
				<div className="row">
					<FileText />
					<span className="grow">{file.name}</span>
					<button
						type="button"
						aria-label="Remove file"
						disabled={busy}
						className="icon"
						onClick={() => {
							token.current = null;
							setFile(null);
							fail("");
						}}
					>
						<X />
					</button>
				</div>
			)}
			<div className="row">
				<label className="clip" title="Attach a file">
					<Paperclip />
					<input
						aria-label="Attach file"
						disabled={busy}
						type="file"
						accept=".png,.jpg,.jpeg,.pdf,.txt"
						onChange={(e) => {
							token.current = null;
							setFile(e.target.files[0]);
							e.target.value = "";
							fail("");
						}}
					/>
				</label>
				<textarea
					ref={input}
					rows={1}
					maxLength={4000}
					aria-label="Message"
					readOnly={busy}
					value={draft}
					onChange={(e) => {
						token.current = null;
						write(e.target.value);
					}}
					onKeyDown={(e) => {
						if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
							e.preventDefault();
							e.currentTarget.form.requestSubmit();
						}
					}}
					placeholder="Write a message…"
				/>
				<button
					className="primary"
					aria-label="Send message"
					disabled={busy || (!draft.trim() && !file)}
				>
					<Send />
				</button>
			</div>
		</form>
	);
}
function Thread({ id, refresh }) {
	const path = "/conversations/" + id;
	const { user, socket } = useApp();
	const [version, update] = useState(0);
	const room = useData(path, null, version);
	const result = useData(path + "/messages", null, version);
	const [older, setOlder] = useState(null);
	const [loading, wait] = useState(false);
	const [error, fail] = useState("");
	const [down, jump] = useState(false);
	const scroll = useRef(null),
		follow = useRef(true),
		height = useRef(0);
	const conversation = room.data?.conversation;
	const messages = Array.from(
		new Map(
			[...(older?.messages || []), ...(result.data?.messages || [])].map((m) => [
				m.sequence,
				m,
			]),
		).values(),
	);
	const last = messages.at(-1)?.sequence;
	const sync = useCallback(() => {
		update((v) => v + 1);
		refresh();
	}, [refresh]);
	useEffect(() => {
		if (!socket) return;
		const key = { projectPublicId: id };
		const join = () => socket.emit("workspace:join", key, () => sync());
		function onMessage(event) {
			if (event.projectPublicId === id) sync();
		}
		function reset(event) {
			if (event.projectPublicId === id) {
				setOlder(null);
				sync();
			}
		}
		if (socket.connected) join();
		socket
			.on("connect", join)
			.on("message:new", onMessage)
			.on("history:changed", reset)
			.on("workspace:revoked", reset);
		return () => {
			socket.emit("workspace:leave", key);
			socket
				.off("connect", join)
				.off("message:new", onMessage)
				.off("history:changed", reset)
				.off("workspace:revoked", reset);
		};
	}, [socket, id, sync]);
	useEffect(() => {
		function read() {
			if (last && !down && !document.hidden)
				api(path + "/read", "PATCH", { through: last })
					.then(refresh)
					.catch(() => {});
		}
		read();
		document.addEventListener("visibilitychange", read);
		return () => document.removeEventListener("visibilitychange", read);
	}, [last, path, refresh, down]);
	useLayoutEffect(() => {
		const el = scroll.current;
		if (!el) return;
		if (height.current) {
			el.scrollTop += el.scrollHeight - height.current;
			height.current = 0;
		} else if (follow.current) el.scrollTop = el.scrollHeight;
	}, [last, older, conversation?.publicId]);
	async function earlier() {
		wait(true);
		fail("");
		try {
			const data = await api(path + "/messages?before=" + messages[0].sequence);
			height.current = scroll.current.scrollHeight;
			setOlder({ messages: [...data.messages, ...messages], hasMore: data.hasMore });
		} catch (e) {
			fail(e.message);
		} finally {
			wait(false);
		}
	}
	if (room.error || result.error)
		return (
			<div className="empty">
				<p>{(room.error || result.error).message}</p>
				<Link to="/messages">All chats</Link>
			</div>
		);
	if (!conversation || !result.data) return <Skeleton kind="bubbles" />;
	const subtitle =
		conversation.kind === "project"
			? "Project group · " + conversation.memberCount + " members"
			: conversation.kind === "direct"
				? "@" + conversation.peer?.username
				: room.data.participants
						.map((p) => (p.publicId === user.publicId ? "You" : p.name))
						.join(", ");
	return (
		<>
			<div className="thread-title row">
				<Link className="back icon" to="/messages" aria-label="All chats">
					<ArrowLeft />
				</Link>
				<Face room={conversation} />
				<div className="grow">
					<h2>{conversation.title}</h2>
					<small title={subtitle}>{subtitle}</small>
				</div>
				<Vista layout="mini" icon={conversation.kind === "project" ? "folder" : "chat"} />
				{conversation.kind === "project" && (
					<Link className="icon" aria-label="View project" to={"/projects/" + id}>
						<FolderKanban />
					</Link>
				)}
			</div>
			<div
				className="thread-scroll"
				ref={scroll}
				onScroll={(e) => {
					const el = e.currentTarget;
					follow.current = el.scrollHeight - el.clientHeight - el.scrollTop < 65;
					jump(!follow.current);
				}}
			>
				{(older?.hasMore ?? result.data.hasMore) && messages.length > 0 && (
					<button className="previous" disabled={loading} onClick={earlier}>
						Earlier messages
					</button>
				)}
				{error && <p role="alert">{error}</p>}
				{!messages.length && <p className="empty">Send the first message in this chat.</p>}
				{messages.map((m, i) => {
					const mine = m.sender?.publicId === user.publicId;
					const split = !i || day(messages[i - 1].createdAt) !== day(m.createdAt);
					const start = split || messages[i - 1]?.sender?.publicId !== m.sender?.publicId;
					return (
						<div key={m.publicId}>
							{split && <div className="date-tag">{day(m.createdAt)}</div>}
							<div className={"bubble " + (mine ? "mine " : "") + (start ? "first" : "")}>
								{start && !mine && conversation.kind !== "direct" && (
									<b>{m.sender?.name || "Former member"}</b>
								)}
								{m.content && <div className="copy">{m.content}</div>}
								{m.links.map((l, index) => (
									<a key={index} href={l} target="_blank" rel="noreferrer">
										{l}
									</a>
								))}
								{m.attachment && (
									<a
										href={"/api" + path + "/messages/" + m.publicId + "/attachment"}
										className="row"
									>
										<FileText />
										{m.attachment.name}
									</a>
								)}
								<time dateTime={m.createdAt}>
									{time(m.createdAt)}
									{mine && <Check aria-label="Sent" />}
								</time>
							</div>
						</div>
					);
				})}
			</div>
			{down && (
				<button
					className="jump"
					aria-label="Latest messages"
					onClick={() => scroll.current.scrollTo({ top: scroll.current.scrollHeight })}
				>
					<ChevronDown />
				</button>
			)}
			{conversation.canSend ? (
				<Composer
					path={path}
					onSent={() => {
						follow.current = true;
						sync();
					}}
				/>
			) : (
				<p className="locked">
					{conversation.kind === "direct"
						? "Reconnect to send messages."
						: "This project is complete."}
				</p>
			)}
		</>
	);
}
export default function Chat() {
	const { id } = useParams();
	const { socket, demo } = useApp();
	const [creating, setCreating] = useState(false);
	const [version, update] = useState(0);
	const pending = useRef(null);
	const refresh = useCallback(() => {
		if (!pending.current)
			pending.current = setTimeout(() => {
				pending.current = null;
				update((v) => v + 1);
			}, 200);
	}, []);
	useEffect(
		() => () => {
			clearTimeout(pending.current);
			pending.current = null;
		},
		[],
	);
	useEffect(() => {
		socket?.on("notifications:updated", refresh).on("connect", refresh);
		return () => {
			socket?.off("notifications:updated", refresh).off("connect", refresh);
		};
	}, [socket, refresh]);
	return (
		<main className={"messenger wrap" + (id ? " viewing" : "") + (demo ? " preview" : "")}>
			<aside className="inbox">
				<Sidebar id={id} version={version} creating={creating} setCreating={setCreating} />
			</aside>
			<section className="thread" aria-label="Conversation">
				{id ? (
					<Thread key={id} id={id} refresh={refresh} />
				) : (
					<div className="welcome">
						<Vista layout="letter" icon="chat" />
						<h2>Your messages</h2>
						<p>Select a conversation or start a new chat.</p>
						{!creating && (
							<button onClick={() => setCreating(true)}>
								<SquarePen />
								New chat
							</button>
						)}
					</div>
				)}
			</section>
		</main>
	);
}
