import { networkPath } from "./utils/network";
import { useNavigationMotion } from "./motion/navigation";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Route, Routes, NavLink, Link, Navigate, useLocation } from "react-router-dom";
import {
	LayoutDashboard,
	Compass,
	FolderKanban,
	Users,
	MessagesSquare,
	Menu,
	X,
} from "lucide-react";
import { io } from "socket.io-client";
import { api, refresh, environment } from "./services/api";
import { Context, useApp } from "./context/app";
import Notifications from "./components/Notifications";
import AccountMenu from "./components/AccountMenu";
import { Feedback } from "./components/Common";
import Discover from "./pages/Discover";

import { Account } from "./pages/Account";
const Terrain = lazy(() => import("./components/Terrain"));
const Landing = lazy(() => import("./pages/Landing"));
const details = () => import("./pages/Details");
const Profile = lazy(() => details().then((m) => ({ default: m.Profile })));
const Project = lazy(() => details().then((m) => ({ default: m.Project })));
const Editor = lazy(() => details().then((m) => ({ default: m.Editor })));
const Work = lazy(() => import("./pages/Work"));
const Chat = lazy(() => import("./pages/Chat"));
const Settings = lazy(() => import("./pages/Settings"));
const Team = lazy(() => import("./pages/Team"));
import { Lists } from "./pages/Workspace";

function Header() {
	const { user } = useApp();
	const location = useLocation();
	const [open, show] = useState(false);
	const navigation = useRef(null);
	const toggle = useRef(null);
	useEffect(() => {
		if (!open) return;
		const desktop = matchMedia("(min-width: 821px)");
		const close = () => show(false);
		function outside({ target }) {
			if (!navigation.current?.contains(target) && !toggle.current?.contains(target)) close();
		}
		navigation.current.querySelector("a")?.focus({ preventScroll: true });
		document.addEventListener("pointerdown", outside);
		document.addEventListener("focusin", outside);
		desktop.addEventListener("change", close);
		return () => {
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("focusin", outside);
			desktop.removeEventListener("change", close);
		};
	}, [open]);
	return (
		<header
			onKeyDown={(event) => {
				if (event.key === "Escape" && open) {
					show(false);
					toggle.current.focus();
				}
			}}
		>
			<div className="wrap row">
				<Link className="brand" to="/">
					<span aria-hidden>&lt;/&gt;</span>DevConnect
				</Link>
				<nav id="navigation" ref={navigation} className={open ? "open" : ""} aria-label="Main">
					{!user ? (
						<>
							<Link to="/discover" onClick={() => show(false)}><FolderKanban /> Projects</Link>
							<Link to="/discover?tab=users" onClick={() => show(false)}><Users /> Developers</Link>
						</>
					) : [
						["/discover", "Discover", Compass],
						["/dashboard", "Dashboard", LayoutDashboard],
						["/projects", "My projects", FolderKanban],
						["/messages", "Messages", MessagesSquare],
					].map(([path, name, Icon]) => (
						<NavLink
							className={({ isActive }) =>
								isActive || (path === "/discover" && location.pathname === "/")
									? "current"
									: ""
							}
							key={path}
							to={path}
							onClick={() => show(false)}
						>
							<Icon />
							{name}
						</NavLink>
					))}
				</nav>
				<div className="row account">
					{user ? (
						<>
							<Notifications />
							<AccountMenu closeNavigation={() => show(false)} />
						</>
					) : (
						<>
							<Link to="/login">Log in</Link>
							<Link className="primary button" to="/signup">
								Sign up
							</Link>
						</>
					)}
					<button
						ref={toggle}
						aria-controls="navigation"
						aria-label="Toggle navigation"
						aria-expanded={open}
						className="mobile icon"
						onClick={() => show(!open)}
					>
						{open ? <X /> : <Menu />}
					</button>
				</div>
			</div>
		</header>
	);
}
function Private({ children }) {
	const { user } = useApp();
	const location = useLocation();
	return user === undefined ? (
		<Feedback loading />
	) : user ? (
		children
	) : (
		<Navigate replace to="/login" state={{ from: location.pathname + location.search }} />
	);
}
function Directory() {
	const { search, pathname } = useLocation();
	const { user } = useApp();
	if (user === undefined) return <Feedback loading />;
	if (!user && pathname === "/") {
		const params = new URLSearchParams(search);
		if (!["tab", "q", "sort", "status", "page"].some((key) => params.has(key))) return <Landing />;
	}
	return <Discover key={new URLSearchParams(search).get("q") || ""} />;
}
function NotFound() {
	return (
		<main className="wrap unavailable">
			<h1>Page not found</h1>
			<p>Check the address or browse projects and developers.</p>
			<Link className="button primary" to="/discover">Back to discovery</Link>
		</main>
	);
}
export default function App() {
	const [demo, setDemo] = useState(false);
	const [user, setUser] = useState();
	const [socket, connect] = useState(null);
	const [count, notify] = useState(0);
	const [saved, save] = useState(() => {
		try {
			const ids = JSON.parse(localStorage.getItem("dc-saved") || "[]");
			return ids.filter(
				(id) =>
					typeof id === "string" &&
					(/^(USR|PRJ)_[\w-]{12}$/.test(id) ||
						(import.meta.env.DEV && id.startsWith("demo-"))),
			);
		} catch {
			return [];
		}
	});
	const location = useLocation();
	const screen = useNavigationMotion(location);
	const legacy = new URLSearchParams(screen.search);
	function toggle(id) {
		const next = saved.includes(id) ? saved.filter((x) => x !== id) : [id, ...saved];
		save(next);
		try {
			localStorage.setItem("dc-saved", JSON.stringify(next));
		} catch {
			window.alert(
				"Browser storage is unavailable. These bookmarks will last until you refresh.",
			);
		}
	}
	useEffect(() => {
		let active = true;
		environment()
			.then((status) => {
				if (active) setDemo(status.demo);
				return status.online;
			})
			.then((ok) => (ok && active ? api("/auth/me") : null))
			.then((d) => {
				if (active) setUser(d?.user || null);
			})
			.catch(() => {
				if (active) setUser(null);
			});
		function end() {
			if (active) setUser(null);
		}
		function shortcut(e) {
			if (
				e.key === "/" &&
				!e.metaKey &&
				!e.ctrlKey &&
				!e.altKey &&
				!document.querySelector("dialog[open]") &&
				!e.target.matches("input,textarea,[role=combobox],[role=option]")
			) {
				const input = document.querySelector("input[type=search]");
				if (input?.getClientRects().length) {
					e.preventDefault();
					input.focus();
				}
			}
		}
		window.addEventListener("session-ended", end);
		window.addEventListener("keydown", shortcut);
		return () => {
			active = false;
			window.removeEventListener("session-ended", end);
			window.removeEventListener("keydown", shortcut);
		};
	}, []);
	useEffect(() => {
		if (!user) return;
		let active = true;
		const client = io({ transports: ["websocket"] });
		const sync = () =>
			api("/notifications/unread-count")
				.then((d) => {
					if (active) notify(d.unreadCount);
				})
				.catch(() => {});
		sync();
		client.on("connect", () => {
			connect(client);
			sync();
		});
		client.on("connect_error", (error) => {
			if (active && error.message === "Unauthorized")
				refresh()
					.then(() => {
						if (active) client.connect();
					})
					.catch(() => {
						if (active) setUser(null);
					});
		});
		client.on("notifications:updated", (d) => notify(d.unreadCount));
		client.on("disconnect", (reason) => {
			if (active && reason === "io server disconnect")
				refresh()
					.then(() => {
						if (active) client.connect();
					})
					.catch(() => {
						if (active) setUser(null);
					});
		});
		return () => {
			active = false;
			client.disconnect();
		};
	}, [user]);
	return (
		<Context.Provider
			value={{ demo, user, setUser, count, notify, socket: user ? socket : null, saved, toggle }}
		>
			<Suspense fallback={null}>
				<Terrain />
			</Suspense>
			<a className="skip-link" href="#page-content">Skip to content</a>
			<Header key={screen.pathname} />
			{import.meta.env.DEV && demo && (
				<div className="demo-note" role="status">
					Local demo · Sample accounts and projects reset on restart
				</div>
			)}
			<div className="route-panel" id="page-content" tabIndex={-1}>
				<Suspense fallback={<Feedback loading />}>
					<Routes location={screen}>
						{["/", "/discover"].map((path) => (
							<Route key={path} path={path} element={<Directory />} />
						))}
						{["login", "signup", "forgot", "reset"].map((mode) => (
							<Route
								key={mode}
								path={"/" + mode}
								element={<Account key={mode} mode={mode} />}
							/>
						))}
						{["/dashboard", "/projects/:id/board"].map((path) => (
							<Route
								key={path}
								path={path}
								element={
									<Private>
										<Work />
									</Private>
								}
							/>
						))}
						<Route path="/profile/:username" element={<Profile key={screen.pathname} />} />
						<Route
							path="/projects/:id/team"
							element={
								<Private>
									<Team key={screen.pathname} />
								</Private>
							}
						/>
						<Route path="/projects/:id" element={<Project key={screen.pathname} />} />
						<Route path="/notifications" element={
							<Private>
								<Navigate replace to="/discover" state={{ inbox: screen.search }} />
							</Private>
						} />
						<Route path="/network" element={
							<Private>
								{user && <Navigate replace to={networkPath(user, legacy.get("view") || "connections", legacy.get("page"))} />}
							</Private>
						} />
						<Route path="/projects" element={<Private><Lists kind="projects" /></Private>} />
						<Route
							path="/projects/new"
							element={
								<Private>
									<Editor />
								</Private>
							}
						/>
						<Route
							path="/projects/:id/edit"
							element={
								<Private>
									<Editor />
								</Private>
							}
						/>
						<Route
							path="/messages/:id?"
							element={
								<Private>
									<Chat />
								</Private>
							}
						/>
						<Route
							path="/settings/:section?"
							element={
								<Private>
									<Settings />
								</Private>
							}
						/>
						<Route path="*" element={<NotFound />} />
					</Routes>
				</Suspense>
			</div>
		</Context.Provider>
	);
}
