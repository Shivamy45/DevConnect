import {
	BoxGeometry,
	Color,
	DirectionalLight,
	Group,
	HemisphereLight,
	InstancedMesh,
	MeshLambertMaterial,
	OrthographicCamera,
	Scene,
	WebGLRenderer,
} from "three";

// Seven-pixel emblems hover above the companion's open palm.
const glyphs = {
	star: ["...#...", "..###..", "#######", ".#####.", "..###..", ".##.##.", ".#...#."],
	heart: [".##.##.", "#######", "#######", ".#####.", "..###..", "...#..."],
	mail: ["#######", "#.....#", ".#...#.", "#.###.#", "#.....#", "#######"],
	chat: ["#######", "#.....#", "#.#.#.#", "#.....#", "#######", ".##....", ".#....."],
	folder: ["###....", "#######", "#.....#", "#######", "#######", "#######"],
	check: ["......#", ".....##", "....##.", "#..##..", "####...", ".##...."],
	key: [".###...", "#...#..", "#...#..", "#...#..", ".####..", ".....##", "......#"],
	plus: ["...#...", "...#...", "#######", "...#...", "...#..."],
	code: ["..#.#..", ".#...#.", "#.....#", ".#...#.", "..#.#.."],
	bell: ["...#...", "..###..", ".#####.", ".#####.", ".#####.", "#######", "...#..."],
	flag: ["#######", "######.", "#####..", "#......", "#......", "#......"],
};

function buildScout(scene) {
	const white = 0xfff5de,
		lilac = 0xb8a2ff,
		ink = 0x231d44,
		purple = 0x7848dc;
	const parts = [];
	const mesh = new InstancedMesh(new BoxGeometry(), new MeshLambertMaterial(), 128);
	mesh.frustumCulled = false;
	scene.add(mesh);
	function joint(parent, x, y, z) {
		const group = new Group();
		group.position.set(x, y, z);
		parent.add(group);
		return group;
	}
	function box(parent, color, x, y, z, w, h, d) {
		const part = joint(parent, x, y, z);
		part.scale.set(w, h, d);
		mesh.setColorAt(parts.length, new Color(color));
		parts.push(part);
		return part;
	}
	const root = joint(scene, 0, 0, 0);
	const body = joint(root, 0, 0, 0);
	const head = joint(body, 0, 2, 0);
	// Stepped enamel shell, inset visor, ear pads and a radio aerial.
	box(head, white, 0, 0, 0, 12, 7, 7);
	box(head, white, 0, 0, 0, 10, 9, 6);
	box(head, lilac, 0, -3.75, 0, 10, 1.5, 6.2);
	box(head, ink, 0, -0.25, 3.5, 10.6, 4.2, 1);
	box(head, ink, 0, -0.25, 3.5, 8.6, 6, 0.96);
	box(head, 0x635394, -3, 2.1, 4, 1.6, 0.45, 0.15);
	box(head, ink, -3, 5.5, -1, 0.55, 2.5, 0.55);
	box(head, 0xff9151, -3, 7, -1, 1.6, 1.6, 1.6);
	const eyes = joint(head, 0, 0, 4.1);
	const smile = joint(head, 0, -1.05, 4.12);
	box(smile, 0x7bffef, 0, -0.35, 0, 1.05, 0.35, 0.15);
	const arms = [],
		sleeves = [];
	for (const side of [-1, 1]) {
		box(smile, 0x7bffef, side * 0.66, 0, 0, 0.34, 0.4, 0.15);
		box(head, purple, side * 6, 0, 0, 2, 4.5, 4.5);
		box(head, lilac, side * 7, 0, 0, 0.6, 3, 3);
		box(head, 0xff9375, side * 3.6, -1.5, 4.1, 1.2, 0.5, 0.2);
		box(eyes, 0x7bffef, side * 2.1, 0, 0, 1.25, 2.4, 0.25);
		const arm = joint(body, side * 4.5, -4, 0);
		box(arm, ink, 0, 0, 0, 1.7, 2.4, 2);
		box(arm, white, 0, -1.4, 0, 2.4, 3, 3);
		box(arm, lilac, 0, -2.9, 0, 1.8, 0.6, 2);
		arms.push(arm);
		sleeves.push(box(body, lilac, side * 3.3, -2, 3, 2, 2, 2));
		box(body, ink, side * 1.8, -7.1, 0, 2.5, 1.8, 3);
		box(body, lilac, side * 1.8, -7.8, 0.6, 2.6, 1, 4);
	}
	box(body, white, 0, -4.5, 0, 7, 4.7, 5);
	box(body, purple, 0, -3, 0, 8, 1.6, 6);
	box(body, 0xff9149, 0, -5, 2.6, 1.8, 1.3, 0.4);
	const scarf = joint(body, -3, -3, -2);
	box(scarf, purple, -2, 0, 0, 5, 1.5, 1);
	box(scarf, 0x9d68ff, -6, 1, 0, 4, 1.5, 1);
	box(scarf, lilac, -8, 1, 0, 0.7, 1.5, 1);
	const emblem = joint(root, 10.4, 3, 1);
	const sparks = [];
	for (let i = 0; i < 12; i++) {
		const spark = joint(root, 0, 0, 0);
		sparks.push(spark);
		box(spark, 0xffe9ae, 0, 0, 0, 0.32, 1.5, 0.25);
		box(spark, 0xffe9ae, 0, 0, 0, 1.5, 0.32, 0.25);
	}
	const fixedCount = parts.length;
	function symbol(icon) {
		emblem.clear();
		parts.length = fixedCount;
		const rows = glyphs[icon] || glyphs.star;
		rows.forEach((row, y) =>
			[...row].forEach((pixel, x) => {
				if (pixel === "#")
					box(
						emblem,
						icon === "heart" ? 0xff6686 : 0xffda70,
						(x - 3) * 0.74,
						(3 - y) * 0.74,
						0,
						0.76,
						0.76,
						0.9,
					);
			}),
		);
		mesh.instanceColor.needsUpdate = true;
		mesh.count = parts.length;
	}
	function pose(t, horizontal, vertical, cover, spin, wave) {
		root.rotation.z = -0.05 * horizontal;
		body.rotation.y = spin - 0.21 + 0.29 * horizontal;
		head.rotation.y = 0.27 * horizontal * (1 - cover);
		head.rotation.x = (vertical * 0.27 + 0.09) * (1 - cover);
		eyes.position.x = horizontal * 0.7 * (1 - cover);
		eyes.scale.y = 1 - 0.91 * cover;
		smile.scale.setScalar(Math.min(1, wave * 2) * (1 - cover));
		arms.forEach((arm, i) => {
			const side = i ? 1 : -1;
			arm.position.set(side * (4.5 - cover * 2.3), -4 + cover * 4.6, cover * 5.6);
			const sleeve = sleeves[i];
			sleeve.scale.set(2 * cover, 5.7 * cover, 2 * cover);
			sleeve.rotation.set(0.78, 0, side * 0.36);
			arm.rotation.z = side * ((i ? 1.94 + wave : 0.43) * (1 - cover) + cover * Math.PI);
		});
		scarf.rotation.z = 0.22 * Math.sin(t * 4) + horizontal * 0.24;
		emblem.position.y = 2.7 + Math.sin(t * 3) * 0.5 + wave;
		emblem.rotation.y = 0.26 + spin;
		emblem.scale.setScalar(1 - cover);
		sparks.forEach((spark, i) => {
			const a = i * 2.4;
			spark.position.set(Math.cos(a) * (14 + i), Math.sin(a) * 10, -5);
			spark.scale.setScalar(0.46 + 0.34 * Math.sin(a + t * 4) + wave * 0.36);
		});
		root.updateMatrixWorld();
		parts.forEach((part, i) => mesh.setMatrixAt(i, part.matrixWorld));
		mesh.instanceMatrix.needsUpdate = true;
	}
	return {
		root,
		symbol,
		pose,
		dispose() {
			mesh.geometry.dispose();
			mesh.material.dispose();
			mesh.dispose();
		},
	};
}

export function mount(canvas, layout) {
	const context = canvas.getContext("webgl2", { alpha: true });
	if (!context) return;
	const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
	const scene = new Scene();
	const camera = new OrthographicCamera(-1, 1, 1, -1, 1, 200);
	camera.position.z = 100;
	const sun = new DirectionalLight(0xffe3b4, 2.1);
	sun.position.set(4, 8, 5);
	scene.add(sun, new HemisphereLight(0xfffaff, 0xb9a0ff, 2.1));
	const scout = buildScout(scene);
	const host = canvas.parentElement;
	let frame,
		last,
		until,
		start = -Infinity,
		paused = false,
		savedUntil = 0;
	let drag = null,
		turn = 0,
		u = 0,
		v = 0,
		x = 0,
		y = 0,
		cover = 0,
		wave = 0;
	let baseX, baseY, icon;
	function wake() {
		if (paused) return;
		until = performance.now() + 1300;
		if (!frame) {
			last = performance.now();
			frame = requestAnimationFrame(draw);
		}
	}
	function draw(now) {
		frame = 0;
		const ease = 1 - Math.exp(-Math.min(now - last, 80) / 115);
		last = now;
		x += (u - x) * ease;
		y += (v - y) * ease;
		cover += (Number(document.activeElement?.type === "password") - cover) * ease;
		const phase = Math.min(1, Math.max(0, (now - start) / 850));
		const lift = Math.sin(Math.PI * phase);
		if (drag === null) turn *= 1 - ease;
		const spin = turn + Math.PI * (1 - Math.cos(phase * Math.PI));
		const t = now / 1000;
		const next = now < savedUntil ? "heart" : host.dataset.icon;
		if (icon !== next) {
			icon = next;
			scout.symbol(icon);
		}
		scout.root.position.set(
			baseX + x * 1.3,
			baseY - y * 0.8 + lift * 1.6 + 0.35 * Math.sin(3 * t),
			0,
		);
		scout.pose(t, x, y, cover, spin, wave * (0.6 + Math.sin(t * 10) * 0.5) + lift);
		host.style.setProperty("--drift", (x * (layout === "account" ? 12 : 4)).toFixed(1) + "px");
		renderer.render(scene, camera);
		if (now < until) frame = requestAnimationFrame(draw);
	}
	function resize() {
		const w = host.clientWidth,
			h = host.clientHeight;
		if (!w || !h) return;
		const small = layout === "discover" && window.innerWidth <= 680;
		const scale = Math.min(
			h / (small ? 64 : layout === "account" ? 35 : layout === "discover" ? 27 : 24),
			w / 30,
			16,
		);
		baseX =
			(w / scale) *
			(layout === "account" ? -0.12 : layout !== "discover" ? -0.04 : small ? -0.27 : 0.084);
		baseY = small ? (-h * 0.11) / scale : 0;
		const ratio = Math.min(window.devicePixelRatio, h < 170 ? 2 : 1.25);
		renderer.setSize(Math.round(w * ratio), Math.round(h * ratio), false);
		camera.right = w / scale / 2;
		camera.left = -camera.right;
		camera.top = h / scale / 2;
		camera.bottom = -camera.top;
		camera.updateProjectionMatrix();
		wake();
	}
	function update() {
		const night = host.dataset.night === "true";
		sun.color.set(night ? 0x93cbff : 0xffe3b4);
		start = performance.now();
		wake();
	}
	function follow(event) {
		if (paused) return;
		const rect = host.getBoundingClientRect();
		const focus = event.type === "focusin";
		const target = focus ? event.target.getBoundingClientRect() : null;
		const px = focus ? target.left + target.width / 2 : event.clientX;
		const py = focus ? target.top + target.height / 2 : event.clientY;
		u = Math.tanh((px - rect.left - rect.width / 2) / Math.max(120, rect.width / 3));
		v = Math.tanh((py - rect.top - rect.height / 2) / Math.max(120, rect.height / 2));
		wave = event.target.closest("button, a") ? 1 : 0;
		wake();
	}
	function react(event) {
		if (paused) return;
		if (event.target.closest(".save[aria-pressed=false]")) {
			savedUntil = performance.now() + 980;
			update();
		} else if (event.target.closest("button[aria-pressed], .work-tabs a")) {
			update();
		}
	}
	const controller = new AbortController();
	const options = { signal: controller.signal, passive: true };
	for (const name of ["pointermove", "pointerdown", "focusin"])
		document.addEventListener(name, follow, options);
	document.addEventListener("focusout", wake, options);
	document.addEventListener("click", react, { ...options, capture: true });
	canvas.addEventListener(
		"pointerdown",
		(event) => {
			if (paused || !event.isPrimary || event.button !== 0) return;
			canvas.setPointerCapture(event.pointerId);
			drag = event.clientX;
			wake();
		},
		options,
	);
	canvas.addEventListener(
		"pointermove",
		(event) => {
			if (drag === null || !event.isPrimary) return;
			turn = (event.clientX - drag) * 0.018;
		},
		options,
	);
	canvas.addEventListener(
		"lostpointercapture",
		() => {
			drag = null;
			if (Math.abs(turn) < 0.08) update();
			else wake();
		},
		options,
	);
	canvas.addEventListener("webglcontextrestored", wake, options);
	const observer = new ResizeObserver(resize);
	observer.observe(host);
	resize();
	update();
	start = -Infinity;
	function pause() {
		paused = true;
		cancelAnimationFrame(frame);
		frame = 0;
		host.style.removeProperty("--drift");
	}
	return {
		pause,
		update,
		resume() {
			paused = false;
			wake();
		},
		dispose() {
			pause();
			controller.abort();
			observer.disconnect();
			scout.dispose();
			renderer.dispose();
			renderer.forceContextLoss();
		},
	};
}
