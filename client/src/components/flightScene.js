import {
	BufferGeometry, Float32BufferAttribute, Mesh, MeshBasicMaterial, DoubleSide,
	OrthographicCamera, Scene, WebGLRenderer, InstancedMesh, PlaneGeometry, Object3D,
} from "three";

// Four folds share a nose. Banking exposes the shaded keel beneath the wings.
function paperPlane() {
	const nose = [1, 0, 0], fold = [-0.6, 0, 0], keel = [-0.64, -0.45, 0];
	const geometry = new BufferGeometry();
	const positions = [], colors = [];
	function face(a, b, shade) {
		positions.push(...nose, ...a, ...b);
		colors.push(...shade, ...shade, ...shade);
	}
	face(fold, [-1, 0.16, -0.77], [1, 0.94, 0.78]);
	face(fold, [-1, 0.16, 0.77], [0.77, 0.67, 1]);
	face(keel, fold, [0.29, 0.15, 0.57]);
	face(keel, [-1, 0.16, 0.77], [0.52, 0.34, 0.84]);
	geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
	geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
	return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true, side: DoubleSide }));
}

export function startFlight(canvas, account) {
	const context = canvas.getContext("webgl2", { alpha: true, antialias: false });
	if (!context) return;
	const renderer = new WebGLRenderer({ canvas, context, alpha: true });
	const scene = new Scene();
	const camera = new OrthographicCamera(0, 1, 1, 0, 1, 500);
	camera.position.z = 250;
	const plane = paperPlane();
	const trail = new InstancedMesh(new PlaneGeometry(), new MeshBasicMaterial({
		color: 0xffe7bd, transparent: true, opacity: 0.85,
	}), 40);
	trail.frustumCulled = false;
	const dot = new Object3D();
	scene.add(plane, trail);
	const host = canvas.parentElement;
	const area = account ? host.parentElement : host;
	let width, height, size, compact, x, y, targetX, targetY;
	let frame, last, until, paused = false, rollStart = -Infinity;
	const points = [];
	function wake(duration = 1200) {
		if (paused) return;
		until = performance.now() + duration;
		if (!frame) {
			last = performance.now();
			frame = requestAnimationFrame(draw);
		}
	}
	function aim(u, v) {
		targetX = width * (account ? 0.12 + u * 0.76 : compact ? 0.1 + u * 0.8 : 0.54 + u * 0.4);
		targetY = height * (compact ? 0.54 + v * 0.15 : account ? 0.1 + v * 0.63 : 0.13 + v * 0.57);
		wake();
	}
	function resize() {
		width = host.clientWidth;
		height = host.clientHeight;
		compact = !account && window.innerWidth <= 680;
		size = Math.min(width * 0.069, height * 0.12, account ? 44 : compact ? 16 : 26);
		// Match the coarser pixel grid of the landscape on high-DPI screens.
		renderer.setSize(Math.ceil(width * 0.72), Math.ceil(height * 0.72), false);
		camera.right = width;
		camera.top = height;
		camera.updateProjectionMatrix();
		points.length = 0;
		aim(account ? 0.31 : 0.24, 0.19);
		x = targetX - Math.min(size * 5, width * (account ? 0.3 : 0.095));
		y = targetY + size * 1.6;
	}
	function draw(now) {
		frame = 0;
		const dt = Math.min(50, now - last);
		last = now;
		const dx = targetX - x, dy = targetY - y;
		const ease = 1 - Math.exp(-dt / 155);
		x += dx * ease;
		y += dy * ease;
		const bank = Math.tanh(dx / size / 3);
		plane.position.set(x, height - y, 0);
		plane.scale.setScalar(size);
		const progress = Math.min(1, Math.max(0, (now - rollStart) / 760));
		const roll = Math.PI * (1 - Math.cos(progress * Math.PI));
		plane.rotation.set(
			0.52 + bank * 0.36 + roll,
			-0.28,
			0.24 - 0.55 * Math.tanh(dy / size / 2),
			"ZYX",
		);

		const previous = points[0];
		if (!previous || Math.hypot(previous.x - x, previous.y - y) > size * 0.32) {
			points.unshift({ x, y, time: now });
			if (points.length > 40) points.pop();
		}
		let count = 0;
		for (const point of points) {
			const fade = 1 - (now - point.time) / 740;
			if (fade <= 0 || Math.hypot(point.x - x, point.y - y) < size) continue;
			dot.position.set(point.x, height - point.y, -60);
			dot.scale.setScalar(1 + size * 0.12 * fade);
			dot.updateMatrix();
			trail.setMatrixAt(count++, dot.matrix);
		}
		trail.count = count;
		trail.instanceMatrix.needsUpdate = true;
		renderer.render(scene, camera);
		if (now < until || count) frame = requestAnimationFrame(draw);
	}
	function follow(event) {
		if (paused) return;
		if (event.type === "pointerdown" && !event.target.closest("form, a, button")) {
			const now = performance.now();
			if (now - rollStart >= 760) rollStart = now;
		}
		const rect = area.getBoundingClientRect();
		aim((event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
	}
	function focus(event) {
		const rect = event.target.getBoundingClientRect();
		const bounds = area.getBoundingClientRect();
		aim(0.8, (rect.top - bounds.top) / bounds.height);
	}
	resize();
	const observer = new ResizeObserver(() => {
		if (width !== host.clientWidth || height !== host.clientHeight) resize();
	});
	observer.observe(host);
	area.addEventListener("pointermove", follow);
	area.addEventListener("pointerdown", follow);
	area.addEventListener("focusin", focus);
	function pause() {
		paused = true;
		cancelAnimationFrame(frame);
		frame = 0;
	}
	return {
		pause,
		resume() {
			paused = false;
			wake();
		},
		dispose() {
			pause();
			observer.disconnect();
			area.removeEventListener("pointermove", follow);
			area.removeEventListener("pointerdown", follow);
			area.removeEventListener("focusin", focus);
			for (const mesh of [plane, trail]) {
				mesh.geometry.dispose();
				mesh.material.dispose();
			}
			trail.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		},
	};
}
