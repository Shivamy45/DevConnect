import { Vector2, MathUtils } from "three";

const { smoothstep, degToRad } = MathUtils;
const origin = new Vector2();

export function animateHost(stage, advance) {
	const parts = Object.fromEntries(
		[...stage.querySelectorAll("[data-part]")].map((el) => [el.dataset.part, el]),
	);
	const transform = (name, value) => parts[name].setAttribute("transform", value);
	const reduced = matchMedia("(prefers-reduced-motion: reduce)");
	let frame,
		previous = 0,
		time = 0,
		wait = 0,
		swap = null,
		paused = true;
	const pointer = new Vector2();
	function look(event) {
		const rect = stage.getBoundingClientRect();
		pointer
			.set(
				(event.clientX - rect.left) / rect.width - 0.5,
				(event.clientY - rect.top) / rect.height - 0.5,
			)
			.clampScalar(-0.5, 0.5);
	}

	// Each hand follows a point on the top edge until it releases the board.
	function draw() {
		const t = swap ?? 0;
		const drop = smoothstep(t, 0, 0.42),
			lift = smoothstep(t, 0.55, 1);
		const lean =
			Math.sin(drop * Math.PI * 0.7) * (1 - smoothstep(t, 0.42, 0.55)) -
			Math.sin((1 - lift) * Math.PI * 0.7) * smoothstep(t, 0.42, 0.55);
		const bob = paused || reduced.matches ? 0 : Math.sin(time * 0.002) * 3;
		const x = lean * 32,
			y = bob + Math.abs(lean) * 10;
		transform("body", `translate(${x} ${y})`);
		transform("head", `rotate(${lean * 11 + pointer.x * 4} 330 194)`);
		const blink =
			paused || reduced.matches
				? 1
				: 1 - Math.max(0, 1 - Math.abs((time % 3700) - 3500) / 90) * 0.94;
		transform(
			"eyes",
			`translate(${lean * 5 + pointer.x * 8} ${135 + pointer.y * 6}) scale(1 ${blink}) translate(0 -135)`,
		);
		function board(name, side, amount) {
			const angle = -side * 78 * amount;
			const center = new Vector2(
				330 + side * 221 * amount,
				307 + bob * (1 - amount) + 38 * amount - 38 * Math.sin(amount * Math.PI),
			);
			transform(name, `translate(${center.x} ${center.y}) rotate(${angle})`);
			return new Vector2(side * 121, -65).rotateAround(origin, degToRad(angle)).add(center);
		}
		const right = board("held", 1, drop),
			left = board("next", -1, 1 - lift);
		function arm(side, grip, release) {
			const name = side === 1 ? "right" : "left";
			const shoulder = new Vector2(330 + x + side * 68, 244 + y);
			const rest = new Vector2(330 + x + side * 80, 319 + y);
			const hand = grip.lerp(rest, release);
			// Bend the two sleeve segments outwards around the midpoint.
			const delta = hand.clone().sub(shoulder);
			const elbow = shoulder
				.clone()
				.lerp(hand, 0.5)
				.add(
					new Vector2(-delta.y, delta.x)
						.normalize()
						.multiplyScalar(side * Math.sqrt(Math.max(0, 80 ** 2 - delta.lengthSq() / 4))),
				);
			for (const path of parts[name + "Arm"].children)
				path.setAttribute(
					"d",
					`M${shoulder.x} ${shoulder.y} L${elbow.x} ${elbow.y} L${hand.x} ${hand.y}`,
				);
			transform(name + "Hand", `translate(${hand.x} ${hand.y}) rotate(${side * release * 17})`);
		}
		const hold = new Vector2(209, 242 + bob);
		arm(
			-1,
			hold.lerp(left, smoothstep(t, 0.16, 0.38)),
			smoothstep(t, 0, 0.12) * (1 - smoothstep(t, 0.38, 0.55)),
		);
		arm(
			1,
			right.lerp(new Vector2(451, 242 + bob), smoothstep(t, 0.57, 0.83)),
			smoothstep(t, 0.42, 0.57) * (1 - smoothstep(t, 0.83, 1)),
		);
	}
	function tick(now) {
		const dt = previous ? Math.min(now - previous, 50) : 0;
		previous = now;
		if (!paused) time += dt;
		if (swap !== null) {
			swap += dt / 1750;
			if (swap >= 1) {
				swap = null;
				advance();
			}
		} else if (!paused && (wait += dt) >= 5000) {
			if (reduced.matches) advance();
			else swap = 0;
			wait = 0;
		}
		draw();
		if (!paused || swap !== null) frame = requestAnimationFrame(tick);
	}
	function start() {
		cancelAnimationFrame(frame);
		previous = 0;
		draw();
		if (!paused || swap !== null) frame = requestAnimationFrame(tick);
	}
	window.addEventListener("pointermove", look);
	return {
		setPaused(value) {
			paused = value;
			start();
		},
		next() {
			if (swap !== null) return;
			wait = 0;
			if (reduced.matches) {
				advance();
				return;
			}
			swap = 0;
			start();
		},
		dispose() {
			cancelAnimationFrame(frame);
			window.removeEventListener("pointermove", look);
		},
	};
}
