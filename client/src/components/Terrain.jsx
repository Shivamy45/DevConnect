import { useEffect, useRef } from "react";
import { PerspectiveCamera, Vector3 } from "three";

// Project a rolling surface into contour lines. Canvas keeps the backdrop
// available without a GPU context and lets us sleep between interactions.
function mountTerrain(canvas) {
	const ctx = canvas.getContext("2d");
	if (!ctx) return;
	const camera = new PerspectiveCamera(42, 1, 0.1, 80);
	const point = new Vector3();
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let frame, width, height, surface;
	let x = 0,
		y = 0,
		targetX = 0,
		targetY = 0;
	function draw() {
		frame = 0;
		x += (targetX - x) * 0.12;
		y += (targetY - y) * 0.12;
		camera.position.set(x, 3.7 + y, 10);
		camera.lookAt(0, 1.6, -5);
		camera.updateMatrixWorld();
		ctx.clearRect(0, 0, width, height);
		const fade = ctx.createLinearGradient(0, 0, width, 0);
		fade.addColorStop(0, "#ab8aff");
		fade.addColorStop(0.52, "#6964bf");
		fade.addColorStop(1, "#71c6db");
		ctx.strokeStyle = fade;
		ctx.lineWidth = 1;
		for (const [i, row] of surface.entries()) {
			ctx.globalAlpha = 0.28 * Math.sin((Math.PI * i) / surface.length);
			ctx.beginPath();
			for (const vertex of row) {
				point.copy(vertex).project(camera);
				ctx.lineTo(((1 + point.x) * width) / 2, ((1 - point.y) * height) / 2);
			}
			ctx.stroke();
		}
		if (Math.abs(targetX - x) + Math.abs(targetY - y) > 0.002) schedule();
	}
	function schedule() {
		if (!frame) frame = requestAnimationFrame(draw);
	}
	function resize() {
		width = canvas.clientWidth;
		height = canvas.clientHeight;
		if (!width || !height) return;
		const ratio = Math.min(devicePixelRatio, 1.5);
		canvas.width = width * ratio;
		canvas.height = height * ratio;
		ctx.scale(ratio, ratio);
		camera.aspect = width / height;
		camera.updateProjectionMatrix();
		surface = Array.from({ length: 52 }, (_, i) => {
			const z = -14 + i * 0.35;
			const radius = (10 - z) * 0.42;
			return Array.from({ length: 109 }, (_, j) => {
				const u = (j - 54) / 42;
				const wave = Math.sin(4 * u + z * 0.38) + 0.45 * Math.cos(7 * u - z * 0.24);
				return new Vector3(
					u * camera.aspect * radius,
					1.1 + 0.18 * z + wave * 1.18 + u * u * 1.45,
					z,
				);
			});
		});
		schedule();
	}
	function scroll() {
		targetY = reduced.matches ? 0 : Math.sin(window.scrollY / 600) * 0.72;
		if (reduced.matches) x = y = targetX = 0;
		schedule();
	}
	function move(e) {
		if (reduced.matches || e.pointerType !== "mouse") return;
		targetX = (e.clientX / width - 0.5) * 1.5;
		schedule();
	}
	window.addEventListener("pointermove", move);
	window.addEventListener("scroll", scroll);
	window.addEventListener("resize", resize);
	reduced.addEventListener("change", scroll);
	resize();
	return () => {
		cancelAnimationFrame(frame);
		window.removeEventListener("pointermove", move);
		window.removeEventListener("scroll", scroll);
		window.removeEventListener("resize", resize);
		reduced.removeEventListener("change", scroll);
	};
}
export default function Terrain() {
	const canvas = useRef(null);
	useEffect(() => mountTerrain(canvas.current), []);
	return <canvas className="terrain" aria-hidden="true" ref={canvas} />;
}
