import { useEffect, useRef } from "react";

export default function Flight({ account = false }) {
	const ref = useRef(null);
	useEffect(() => {
		const canvas = ref.current;
		const reduced = matchMedia("(prefers-reduced-motion: reduce)");
		let visible = false, loading = false, scene;
		async function sync() {
			if (reduced.matches || !visible || document.hidden) {
				scene?.pause();
				if (reduced.matches) canvas.hidden = true;
				return;
			}
			canvas.hidden = false;
			if (scene) return scene.resume();
			if (loading) return;
			loading = true;
			try {
				const { startFlight } = await import("./flightScene");
				if (canvas.isConnected && !reduced.matches && visible && !document.hidden)
					scene = startFlight(canvas, account);
			} catch {
				// The CSS landscape and all controls work without WebGL.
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
			visible = false;
			observer.disconnect();
			reduced.removeEventListener("change", sync);
			document.removeEventListener("visibilitychange", sync);
			scene?.dispose();
		};
	}, [account]);
	return <canvas ref={ref} className="flight" aria-hidden="true" />;
}
