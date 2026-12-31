import { useNavigationType } from "react-router-dom";
import { useEffect, useLayoutEffect, useRef } from "react";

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

// Wait for lazy screens and async records, without delaying navigation or
// retaining copies of private page contents in an overlay.
function reveal(source, path) {
	const account = /^\/(login|signup|forgot|reset)$/.test(path);
	const thread = path.startsWith("/messages/");
	const target = path.startsWith("/profile/")
		? ".profile-layout"
		: path.startsWith("/projects/")
			? ".project-layout,.project-form,.work,.team-screen"
			: account
				? ".account-form .narrow"
				: thread
					? ".thread:has(.thread-title)"
					: path.startsWith("/settings")
						? ".settings-body"
						: ".hero,main:not(:has(> .skeleton:only-child)),#root>.empty";
	function show() {
		const page = document.querySelector(target);
		if (!page || reduced()) return false;
		if (account) {
			const sign = path === "/signup" ? 1 : -1;
			page.animate(
				[
					{
						opacity: 0.4,
						transform: `perspective(1100px) rotateY(${sign * 42}deg) translateX(${sign * 18}px)`,
					},
					{ opacity: 1, transform: "none" },
				],
				{ duration: 415, easing },
			);
		} else if (
			source?.surface &&
			page.matches(".project-layout, .profile-layout, .thread, .work, .project-form")
		) {
			const r = rect(page),
				from = source.surface;
			const x = from.left + from.width / 2 - r.left,
				y = from.top + from.height / 2 - r.top;
			page.animate(
				[
					{ clipPath: `circle(${from.width / 3}px at ${x}px ${y}px)`, opacity: 0.65 },
					{
						clipPath: `circle(${Math.hypot(r.width + Math.abs(x), r.height + Math.abs(y))}px at ${x}px ${y}px)`,
						opacity: 1,
					},
				],
				{ duration: 440, easing },
			);
			expand(
				page.querySelector(
					".thread-title .avatar, .profile-layout aside>.avatar, .project-layout>.row>.mark, .work-head>.mark",
				),
				source.mark,
			);
		} else {
			page.animate(
				[
					{ opacity: 0.5, transform: "perspective(1200px) translateY(14px) translateZ(-32px)" },
					{ opacity: 1, transform: "none" },
				],
				{ duration: 310, easing },
			);
		}
		return true;
	}
	if (show()) return;
	const observer = new MutationObserver(() => {
		if (show()) stop();
	});
	observer.observe(document.getElementById("root"), { childList: true, subtree: true });
	const timer = setTimeout(stop, 3000);
	function stop() {
		observer.disconnect();
		clearTimeout(timer);
	}
	return stop;
}
export function useNavigationMotion(path) {
	const pending = useRef(null);
	const type = useNavigationType();
	const previous = useRef(path);
	useEffect(() => {
		function capture(e) {
			if (reduced() || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
			const link = e.target.closest("a[href]");
			if (!link || link.origin !== location.origin || link.target === "_blank") return;
			const tile =
				link.closest(
					".card,.contact,.work-line,.repo-grid>a,.map-detail,.map-center,.connections-grid>.row",
				) || link;
			pending.current = {
				path: link.pathname,
				time: performance.now(),
				surface: rect(tile),
				mark: rect(tile.querySelector(".avatar,.mark")),
			};
		}
		document.addEventListener("click", capture, true);
		let disposed = false,
			cleanup;
		if (matchMedia("(hover:hover) and (pointer:fine)").matches)
			import("./depth")
				.then((mod) => {
					if (!disposed) cleanup = mod.installDepth();
				})
				.catch(() => {});
		return () => {
			document.removeEventListener("click", capture, true);
			disposed = true;
			cleanup?.();
		};
	}, []);
	useLayoutEffect(() => {
		if (previous.current === path) return;
		previous.current = path;
		if (type !== "POP") window.scrollTo(0, 0);
		const next = pending.current;
		pending.current = null;
		if (reduced() || !Element.prototype.animate) return;
		const source = next?.path === path && performance.now() - next.time < 1500 ? next : null;
		return reveal(source, path);
	}, [path, type]);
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
			next.set(id, location);
		}
		last.current = next;
	});
	return ref;
}
