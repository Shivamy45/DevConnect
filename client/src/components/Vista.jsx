import { useEffect, useRef, useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import "../styles/vista.css";

function readNight() {
	try {
		return sessionStorage.getItem("dc-night") === "yes";
	} catch {
		return false;
	}
}

// A chat pane can move between the inbox and thread at a breakpoint.
let nightSky = readNight();
const listeners = new Set();
function subscribe(listener) {
	listeners.add(listener);
	return () => listeners.delete(listener);
}
function currentSky() {
	return nightSky;
}

export default function Vista({ icon = "star", layout = "strip" }) {
	const ref = useRef(null);
	const active = useRef(null);
	const night = useSyncExternalStore(subscribe, currentSky);
	function toggle() {
		nightSky = !night;
		listeners.forEach((listener) => listener());
		try {
			sessionStorage.setItem("dc-night", night ? "no" : "yes");
		} catch {
			// Private browsing may restrict storage.
		}
	}
	useEffect(() => {
		const canvas = ref.current;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let visible = false,
			loading = false,
			disposed = false;
		async function sync() {
			if (disposed) return;
			if (!visible || document.hidden || reduced.matches) {
				active.current?.pause();
				canvas.hidden = reduced.matches;
				return;
			}
			canvas.hidden = false;
			if (active.current) return active.current.resume();
			if (loading) return;
			loading = true;
			try {
				const { mount } = await import("./companion");
				if (!disposed && visible && !document.hidden && !reduced.matches)
					active.current = mount(canvas, layout);
			} catch {
				// The landscape and sky switch still work without WebGL.
				canvas.hidden = true;
			} finally {
				loading = false;
			}
		}
		const observer = new IntersectionObserver(([entry]) => {
			visible = entry.isIntersecting;
			sync();
		});
		observer.observe(canvas.parentElement);
		reduced.addEventListener("change", sync);
		document.addEventListener("visibilitychange", sync);
		return () => {
			disposed = true;
			observer.disconnect();
			reduced.removeEventListener("change", sync);
			document.removeEventListener("visibilitychange", sync);
			active.current?.dispose();
			active.current = null;
		};
	}, [layout]);
	useEffect(() => {
		active.current?.update();
	}, [icon, night]);
	const label = night ? "Switch to sunset" : "Switch to night sky";
	return (
		<div className={`vista vista-${layout}`} data-night={night} data-icon={icon}>
			<canvas ref={ref} aria-hidden="true" />
			<button
				type="button"
				className="sky-switch"
				aria-label={label}
				title={label}
				onClick={toggle}
			>
				{night ? <Sun /> : <Moon />}
			</button>
		</div>
	);
}
