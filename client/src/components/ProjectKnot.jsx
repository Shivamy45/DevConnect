import { TorusKnotGeometry, Vector3, Euler } from "three";
import { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";
import { Mark } from "./Common";

// Draw the projected cross sections as fine ink lines. The HTML project links
// stay readable at every zoom level, including browsers without WebGL.
function drawKnot(canvas) {
	const ctx = canvas.getContext("2d");
	if (!ctx) return;
	const segments = 196,
		sides = 26;
	const geometry = new TorusKnotGeometry(1, 0.39, segments, sides, 2, 3);
	const points = Array.from({ length: segments }, (_, i) =>
		Array.from({ length: sides }, (_, j) =>
			new Vector3().fromBufferAttribute(geometry.attributes.position, i * (sides + 1) + j),
		),
	);
	geometry.dispose();
	const rotation = new Euler(),
		point = new Vector3();
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let frame,
		yaw = 0,
		pitch = 0,
		targetX = 0,
		targetY = 0;
	const strips = points.map((ring, i) => ({ ring, i, depth: 0, path: null }));
	function paint() {
		frame = 0;
		const ease = reduced.matches ? 1 : 0.17;
		yaw += (targetX - yaw) * ease;
		pitch += (targetY - pitch) * ease;
		rotation.set(-0.56 + pitch, -0.24 + yaw, 0.2);
		const w = canvas.width,
			h = canvas.height;
		ctx.clearRect(0, 0, w, h);
		const unit = Math.min(w / 4.2, h / 3.78);
		for (const strip of strips) {
			const path = new Path2D();
			let depth = 0;
			for (const vertex of strip.ring) {
				point.copy(vertex).applyEuler(rotation);
				const scale = (unit * 7) / (7 - point.z);
				path.lineTo(w / 2 + point.x * scale, h / 2 - point.y * scale);
				depth += point.z;
			}
			path.closePath();
			strip.path = path;
			strip.depth = depth / sides;
		}
		strips.sort((a, b) => a.depth - b.depth);
		ctx.lineWidth = Math.max(1, unit / 110);
		for (const { path, i, depth } of strips) {
			const t = (1 + Math.sin((i * 4 * Math.PI) / segments + 0.5)) / 2;
			const hue = 244 + 54 * t;
			ctx.fillStyle = `hsla(${hue},65%,${15 + depth * 5}%,0.26)`;
			ctx.fill(path);
			ctx.strokeStyle = `hsl(${hue},96%,${61 + depth * 17}%)`;
			ctx.stroke(path);
		}
		if (Math.abs(targetX - yaw) + Math.abs(targetY - pitch) > 0.002)
			frame = requestAnimationFrame(paint);
	}
	function schedule() {
		if (!frame) frame = requestAnimationFrame(paint);
	}
	function move(e) {
		if (reduced.matches || (e.pointerType !== "mouse" && !e.buttons)) return;
		const rect = canvas.getBoundingClientRect();
		targetX = ((e.clientX - rect.left - rect.width / 2) / rect.width) * 1.4;
		targetY = ((e.clientY - rect.top - rect.height / 2) / rect.height) * 0.85;
		schedule();
	}
	function reset() {
		targetX = targetY = 0;
		schedule();
	}
	const observer = new ResizeObserver(() => {
		const ratio = Math.min(2, window.devicePixelRatio);
		canvas.width = Math.round(canvas.clientWidth * ratio);
		canvas.height = Math.round(canvas.clientHeight * ratio);
		schedule();
	});
	observer.observe(canvas);
	canvas.addEventListener("pointermove", move);
	canvas.addEventListener("pointerleave", reset);
	reduced.addEventListener("change", reset);
	return () => {
		observer.disconnect();
		canvas.removeEventListener("pointermove", move);
		canvas.removeEventListener("pointerleave", reset);
		reduced.removeEventListener("change", reset);
		cancelAnimationFrame(frame);
	};
}

export default function ProjectKnot({ projects }) {
	const ref = useRef(null);
	useEffect(() => drawKnot(ref.current), []);
	return (
		<div className="project-knot">
			<canvas ref={ref} aria-hidden="true" />
			{projects.slice(0, 3).map((item, i) => (
				<Link
					key={item.publicId}
					className={"knot-link row point-" + i}
					to={"/projects/" + item.publicId}
				>
					<Mark item={item} />
					<span>{item.title}</span>
					<ArrowUpRight />
				</Link>
			))}
		</div>
	);
}
