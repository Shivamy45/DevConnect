import { Euler, Matrix4 } from "three";

// Rotate DOM surfaces in camera space without rasterizing forms or text.
const plane = new Matrix4(),
	rotation = new Euler();
const panels =
	".card, .ticket, .repo-grid>a, .connections-grid>.row, .account-form .narrow, .dashboard-tile, .map-detail, .profile-layout aside>.avatar";
const magnetic = "button.primary, a.primary, .save, header .icon, .map-controls button";
function reset(el) {
	if (!el) return;
	for (const prop of ["--mx", "--my", "--plane", "--pull-x", "--pull-y"])
		el.style.removeProperty(prop);
	delete el.dataset.lit;
}
export function installDepth() {
	const fine = matchMedia(
		"(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)",
	);
	let frame, current, button, x, y;
	function clear() {
		cancelAnimationFrame(frame);
		frame = 0;
		reset(current);
		reset(button);
		current = button = null;
	}
	function paint() {
		frame = 0;
		if (current) {
			const r = current.getBoundingClientRect();
			const u = Math.min(1, Math.max(0, (x - r.left) / r.width)),
				v = Math.min(1, Math.max(0, (y - r.top) / r.height));
			const angle = current.matches(".narrow, .dashboard-tile") ? 0.024 : 0.075;
			rotation.set((0.5 - v) * angle, (u - 0.5) * angle, 0);
			plane.makeRotationFromEuler(rotation);
			current.style.setProperty("--mx", u * 100 + "%");
			current.style.setProperty("--my", v * 100 + "%");
			current.style.setProperty("--plane", "matrix3d(" + plane.elements.join(",") + ")");
			current.dataset.lit = "true";
		}
		if (button) {
			const r = button.getBoundingClientRect();
			button.style.setProperty("--pull-x", ((x - r.left) / r.width - 0.5) * 6 + "px");
			button.style.setProperty("--pull-y", ((y - r.top) / r.height - 0.5) * 5 + "px");
		}
	}
	function move(event) {
		if (!fine.matches || event.pointerType !== "mouse" || event.buttons) return;
		const panel = event.target.closest(panels),
			magnet = event.target.closest(magnetic);
		if (panel !== current) reset(current);
		if (magnet !== button) reset(button);
		current = panel;
		button = magnet;
		x = event.clientX;
		y = event.clientY;
		if (!frame && (current || button)) frame = requestAnimationFrame(paint);
	}
	const abort = new AbortController();
	const options = { signal: abort.signal, passive: true };
	document.addEventListener("pointermove", move, options);
	document.addEventListener("pointerleave", clear, options);
	document.addEventListener("dragstart", clear, options);
	document.addEventListener("scroll", clear, { ...options, capture: true });
	window.addEventListener("blur", clear, options);
	fine.addEventListener("change", clear, options);
	return () => {
		abort.abort();
		clear();
	};
}
