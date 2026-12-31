import { useLayoutEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, RotateCcw, RotateCw } from "lucide-react";
import { PerspectiveCamera, Vector3 } from "three";
import { Avatar } from "./Common";
import "../styles/network.css";

const turn = Math.PI * 2;

// Project both the interactive HTML targets and SVG paths with the same camera.
// This keeps labels sharp, tabbable and usable even without a GPU context.
function orbit(stage, count) {
	const camera = new PerspectiveCamera(48, 1, 0.1, 20);
	camera.position.z = 5;
	camera.updateMatrixWorld();
	const point = new Vector3();
	const nodes = [...stage.querySelectorAll(".map-node")];
	const paths = [...stage.querySelectorAll(".map-link")];
	const rings = [...stage.querySelectorAll(".map-ring")];
	const motion = matchMedia("(prefers-reduced-motion: reduce)");
	let yaw = 0,
		target = 0,
		tilt = 0,
		pitch = 0,
		frame,
		previous,
		drag;
	function project(angle, radius) {
		point.set(Math.cos(angle) * radius, Math.sin(angle) * radius, 0);
		point.applyAxisAngle(axis, 0.42 + pitch);
		point.project(camera);
		return [50 + point.x * 49, 50 - point.y * 48];
	}
	const axis = new Vector3(1, 0, 0);
	function draw() {
		rings.forEach((path, i) => {
			const points = Array.from({ length: 72 }, (_, j) =>
				project((turn * j) / 72, [0.85, 1.52, 1.98][i]),
			);
			path.setAttribute("d", "M" + points.join("L") + "Z");
		});
		nodes.forEach((node, i) => {
			const angle = (turn * i) / count + yaw - 0.42;
			const [x, y] = project(angle, 1.52);
			const [cx, cy] = project(angle + 0.38, 0.81);
			node.style.left = x + "%";
			node.style.top = y + "%";
			node.style.setProperty("--depth", 1 + 0.12 * Math.sin(angle));
			paths[i].setAttribute("d", `M50 50 Q${cx} ${cy} ${x} ${y}`);
		});
	}
	function tick(now) {
		const step = motion.matches ? 1 : 1 - Math.exp(-Math.min(now - previous, 64) / 92);
		previous = now;
		yaw += (target - yaw) * step;
		pitch += (tilt - pitch) * step;
		draw();
		frame =
			Math.abs(target - yaw) + Math.abs(tilt - pitch) > 0.001 ? requestAnimationFrame(tick) : 0;
	}
	function wake() {
		if (frame) return;
		previous = performance.now();
		frame = requestAnimationFrame(tick);
	}
	const abort = new AbortController();
	const options = { signal: abort.signal };
	stage.addEventListener(
		"pointerdown",
		(e) => {
			if (!e.isPrimary || e.button !== 0 || e.target.closest("button,a")) return;
			stage.setPointerCapture(e.pointerId);
			drag = { x: e.clientX, y: e.clientY, yaw: target };
		},
		options,
	);
	stage.addEventListener(
		"pointermove",
		(e) => {
			if (!drag || !stage.hasPointerCapture(e.pointerId)) return;
			target = drag.yaw + ((e.clientX - drag.x) * turn) / stage.clientWidth;
			tilt = Math.min(0.25, Math.max(-0.35, (e.clientY - drag.y) / stage.clientHeight));
			wake();
		},
		options,
	);
	stage.addEventListener(
		"lostpointercapture",
		() => {
			drag = null;
		},
		options,
	);
	draw();
	return {
		rotate(direction) {
			target += (direction * turn) / Math.max(4, count);
			wake();
		},
		dispose() {
			abort.abort();
			cancelAnimationFrame(frame);
		},
	};
}

export default function ConnectionMap({ rows, user, actions }) {
	const stage = useRef(null),
		controls = useRef(null);
	const [id, select] = useState(null);
	const person = (row) => (row.sender?.publicId === user.publicId ? row.receiver : row.sender);
	const selected = rows.find((r) => r.publicId === id) || rows[0];
	const peer = person(selected);
	useLayoutEffect(() => {
		const instance = orbit(stage.current, rows.length);
		controls.current = instance;
		return () => instance.dispose();
	}, [rows]);
	return (
		<section className="map-layout" aria-label="Connection map">
			<div className="map-pane">
				<div className="map-stage" ref={stage}>
					<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
						{[0, 1, 2].map((i) => (
							<path key={i} className="map-ring" />
						))}
						{rows.map((row) => (
							<path key={row.publicId} className="map-link" data-selected={selected === row} />
						))}
					</svg>
					<Link to={"/profile/" + user.username} className="map-center">
						<Avatar person={user} />
						You
					</Link>
					{rows.map((row) => (
						<button
							className="map-node"
							key={row.publicId}
							aria-pressed={selected === row}
							onClick={() => select(row.publicId)}
							title={person(row).name}
						>
							<Avatar person={person(row)} />
							<span>{person(row).name}</span>
						</button>
					))}
				</div>
				<div className="map-controls row">
					<small className="grow">Drag to rotate</small>
					<button
						className="icon"
						aria-label="Rotate left"
						onClick={() => controls.current.rotate(-1)}
					>
						<RotateCcw />
					</button>
					<button
						className="icon"
						aria-label="Rotate right"
						onClick={() => controls.current.rotate(1)}
					>
						<RotateCw />
					</button>
				</div>
			</div>
			<aside>
				<div className="map-detail" key={selected.publicId}>
					<Link className="row" to={"/profile/" + peer.username}>
						<Avatar person={peer} />
						<div className="grow">
							<h2>{peer.name}</h2>
							<small>@{peer.username}</small>
						</div>
						<ArrowUpRight />
					</Link>
					{actions(selected, peer)}
				</div>
				<div className="map-roster">
					{rows.map((row) => (
						<button
							key={row.publicId}
							aria-pressed={selected === row}
							onClick={() => select(row.publicId)}
						>
							<Avatar person={person(row)} />
							<span>{person(row).name}</span>
						</button>
					))}
				</div>
			</aside>
		</section>
	);
}
