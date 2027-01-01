import "../styles/navigation.css";
import { flushSync } from "react-dom";
import { useNavigationType } from "react-router-dom";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const easing = "cubic-bezier(.2,.8,.18,1)";
const rect = (el) => el?.getBoundingClientRect();
function expand(el, from, duration = 390) {
	const to = rect(el);
	if (!from || !to?.width || !to.height || !from.width) return;
	const dx = from.left - to.left,
		dy = from.top - to.top;
	const sx = from.width / to.width,
		sy = from.height / to.height;
	if (Math.abs(dx) + Math.abs(dy) < 1 && Math.abs(sx - 1) + Math.abs(sy - 1) < 0.01) return;
	el.animate(
		[
			{ transformOrigin: "0 0", transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})` },
			{ transformOrigin: "0 0", transform: "none" },
		],
		{ duration, easing },
	);
}

// Search text, sorting and other filter edits already animate with useReflow.
// Only changes of screen (including URL-backed tabs) need a transition.
function surface(from, to) {
	if (from.pathname !== to.pathname) {
		if ([from, to].every(({ pathname }) => /^\/messages(?:\/|$)/.test(pathname)))
			return matchMedia("(max-width: 820px)").matches ? "mobile-chat" : "chat";
		return "page";
	}
	const a = new URLSearchParams(from.search),
		b = new URLSearchParams(to.search);
	if (a.get("tab") !== b.get("tab")) return "directory";
	if (["view", "task", "goal", "unread"].some((k) => a.get(k) !== b.get(k))) return "section";
	return null;
}

const selectors = {
	chat: ".thread",
	"mobile-chat": ".messenger",
	directory: ".directory-results",
};

// Resolve as soon as the primary content replaces a lazy route or data skeleton.
// Secondary widgets (recommendations, GitHub, etc.) never hold up the page.
function onContent(kind, show) {
	const panel = document.querySelector(".route-panel");
	const selector = selectors[kind];
	function ready() {
		const target = selector ? panel.querySelector(selector) : panel;
		if (
			!target ||
			target.querySelector(
				":scope > .skeleton, :scope > main > .skeleton, .thread > .skeleton, .directory-results > .skeleton",
			)
		)
			return false;
		show(target);
		return true;
	}
	if (ready()) return;
	const observer = new MutationObserver(() => {
		if (ready()) observer.disconnect();
	});
	observer.observe(panel, { childList: true, subtree: true });
	return () => observer.disconnect();
}

function enter(el, kind, direction) {
	if (reduced() || !el.animate) return;
	const slide = kind.includes("chat");
	el.animate(
		[
			{ opacity: 0, transform: slide ? `translateX(${22 * direction}px)` : "translateY(14px)" },
			{ opacity: 1, transform: "none" },
		],
		{ duration: slide ? 320 : 380, easing: "cubic-bezier(.22,.61,.28,1)" },
	);
}

// Hold the previous route until the browser captures its outgoing frame.
// React Router still owns navigation, history and the location state.
export function useNavigationMotion(location) {
	const type = useNavigationType();
	const [screen, display] = useState(location);
	const shown = useRef(location);
	useEffect(() => {
		let disposed = false,
			cleanup;
		if (matchMedia("(hover:hover) and (pointer:fine)").matches)
			import("./depth")
				.then((mod) => {
					if (!disposed) cleanup = mod.installDepth();
				})
				.catch(() => {});
		return () => {
			disposed = true;
			cleanup?.();
		};
	}, []);

	useLayoutEffect(() => {
		const from = shown.current;
		if (from === location) return;
		const kind = surface(from, location);
		const direction = type === "POP" || location.pathname === "/messages" ? -1 : 1;
		const root = document.documentElement;
		function commit() {
			shown.current = location;
			display(location);
			if (type !== "POP" && from.pathname !== location.pathname && kind !== "chat")
				window.scrollTo(0, 0);
		}
		if (!kind || reduced()) {
			commit();
			return;
		}
		let cancelled = false,
			stop,
			timer,
			release,
			transition;
		function fallback() {
			stop = onContent(kind, (el) => enter(el, kind, direction));
		}
		function clear() {
			clearTimeout(timer);
			delete root.dataset.motion;
			delete root.dataset.loadingRoute;
			root.style.removeProperty("--travel");
		}
		if (!document.startViewTransition) {
			queueMicrotask(() => {
				if (cancelled) return;
				flushSync(commit);
				if (!cancelled) fallback();
			});
		} else {
			root.dataset.motion = kind;
			root.style.setProperty("--travel", direction * 26 + "px");
			transition = document.startViewTransition(() => {
				if (cancelled) return;
				flushSync(commit);
				if (cancelled) return;
				return new Promise((resolve) => {
					release = resolve;
					// Don't freeze input on a slow request. Show the regular skeleton and
					// animate the real content when it arrives, however long that takes.
					timer = setTimeout(() => {
						root.dataset.loadingRoute = "";
						stop?.();
						fallback();
						resolve();
					}, 110);
					stop = onContent(kind, () => {
						clearTimeout(timer);
						resolve();
					});
				});
			});
			// Resizing or rotating during capture cancels the animation, not navigation.
			transition.ready.catch(() => {});
			transition.finished.finally(() => {
				if (!cancelled) clear();
			});
		}
		return () => {
			cancelled = true;
			stop?.();
			release?.();
			transition?.skipTransition();
			clear();
		};
	}, [location, type]);
	return screen;
}
// Measure the previous rendered arrangement, even if a loading skeleton
// briefly replaces it during a sort, a filter change or a task update.
export function useReflow() {
	const ref = useRef(null),
		last = useRef(new Map());
	useLayoutEffect(() => {
		const el = ref.current;
		if (!el || reduced() || !Element.prototype.animate) return;
		const next = new Map();
		const root = rect(el);
		for (const item of el.querySelectorAll("[data-flow]")) {
			const id = item.dataset.flow;
			const box = rect(item);
			const location = {
				left: box.left - root.left,
				top: box.top - root.top + el.scrollTop,
				width: box.width,
				height: box.height,
			};
			const before = last.current.get(id);
			next.set(id, location);
			if (document.documentElement.dataset.motion) continue;
			if (before && !item.getAnimations().length)
				expand(
					item,
					{ ...before, left: root.left + before.left, top: root.top + before.top - el.scrollTop },
					350,
				);
			else if (!before)
				item.animate(
					[
						{ opacity: 0.2, transform: "translateY(14px) scale(.98)" },
						{ opacity: 1, transform: "none" },
					],
					{ duration: 280, easing, delay: Math.min(7, next.size) * 28, fill: "backwards" },
				);
		}
		last.current = next;
	});
	return ref;
}
