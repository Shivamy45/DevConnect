import { useEffect, useRef, useState } from "react";
import { Camera, ImagePlus, RotateCcw } from "lucide-react";
import { useApp } from "../context/app";
import { api } from "../services/api";
import Confirm from "./Confirm";
import { Avatar } from "./Common";

const initial = { x: 0, y: 0, zoom: 1 };
function frame(image, position) {
	const size = Math.min(image.width, image.height) / position.zoom;
	const xLimit = (image.width - size) / 2,
		yLimit = (image.height - size) / 2;
	const x = Math.max(-xLimit, Math.min(xLimit, position.x));
	const y = Math.max(-yLimit, Math.min(yLimit, position.y));
	return { x, y, zoom: position.zoom, size, left: xLimit - x, top: yLimit - y };
}
function Crop({ image, cancel, save }) {
	const dialog = useRef(null),
		canvas = useRef(null),
		drag = useRef(null);
	const [position, set] = useState(initial);
	const [busy, wait] = useState(false);
	const [error, fail] = useState("");
	useEffect(() => {
		const el = dialog.current;
		el.showModal();
		return () => el.close();
	}, []);
	useEffect(() => {
		const { size, left, top } = frame(image, position);
		const ctx = canvas.current.getContext("2d");
		ctx.clearRect(0, 0, 500, 500);
		ctx.imageSmoothingQuality = "high";
		ctx.drawImage(image, left, top, size, size, 0, 0, 500, 500);
	}, [image, position]);
	function start(e) {
		if (busy || !e.isPrimary || e.button !== 0) return;
		e.currentTarget.setPointerCapture(e.pointerId);
		drag.current = { position: frame(image, position), x: e.clientX, y: e.clientY };
	}
	function move(e) {
		const from = drag.current;
		if (!from || !e.currentTarget.hasPointerCapture(e.pointerId) || busy) return;
		const scale = from.position.size / e.currentTarget.clientWidth;
		set(
			frame(image, {
				...from.position,
				x: from.position.x + (e.clientX - from.x) * scale,
				y: from.position.y + (e.clientY - from.y) * scale,
			}),
		);
	}
	function key(e) {
		const step = frame(image, position).size * (e.shiftKey ? 0.1 : 0.025);
		const delta = {
			ArrowLeft: [-step, 0],
			ArrowRight: [step, 0],
			ArrowUp: [0, -step],
			ArrowDown: [0, step],
		}[e.key];
		if (!delta || busy) return;
		e.preventDefault();
		set(frame(image, { ...position, x: position.x + delta[0], y: position.y + delta[1] }));
	}
	async function upload() {
		if (busy) return;
		wait(true);
		fail("");
		try {
			const blob = await new Promise((resolve) =>
				canvas.current.toBlob(resolve, "image/webp", 0.94),
			);
			if (!blob) throw new Error("Couldn’t prepare this photo. Choose another image.");
			const form = new FormData();
			form.append("avatar", blob, "avatar." + blob.type.split("/")[1]);
			await save(form);
		} catch (e) {
			fail(e.message);
			wait(false);
		}
	}
	return (
		<dialog
			className="crop-dialog"
			ref={dialog}
			aria-labelledby="crop-heading"
			onCancel={(e) => {
				e.preventDefault();
				if (!busy) cancel();
			}}
		>
			<div className="row">
				<h2 id="crop-heading" className="grow">
					Adjust photo
				</h2>
				<button
					type="button"
					className="icon"
					title="Reset crop"
					aria-label="Reset crop"
					disabled={busy}
					onClick={() => set(initial)}
				>
					<RotateCcw />
				</button>
			</div>
			<canvas
				width="500"
				height="500"
				tabIndex={0}
				ref={canvas}
				aria-label="Photo preview. Use arrow keys to move the photo."
				onKeyDown={key}
				onPointerDown={start}
				onPointerMove={move}
				onLostPointerCapture={() => (drag.current = null)}
			/>
			<small>Drag the photo or use the arrow keys to position it.</small>
			<label className="row">
				Zoom
				<input
					type="range"
					min="1"
					max="4"
					step=".01"
					value={position.zoom}
					disabled={busy}
					onChange={(e) => set(frame(image, { ...position, zoom: Number(e.target.value) }))}
				/>
				<output>{Math.round(position.zoom * 100)}%</output>
			</label>
			{error && <p role="alert">{error}</p>}
			<div className="row">
				<button disabled={busy} onClick={cancel}>
					Cancel
				</button>
				<button disabled={busy} className="primary" onClick={upload}>
					{busy ? "Saving…" : "Save photo"}
				</button>
			</div>
		</dialog>
	);
}

export default function PhotoEditor() {
	const { user, setUser } = useApp();
	const file = useRef(null),
		trigger = useRef(null);
	const [image, show] = useState(null);
	function closeCrop() {
		show(null);
		requestAnimationFrame(() => trigger.current?.focus());
	}
	const [loading, wait] = useState(false);
	const [error, fail] = useState("");
	const [message, notify] = useState("");
	const [over, highlight] = useState(false);
	const custom = !!user.profilePic?.url;
	useEffect(() => () => image?.close(), [image]);
	async function pick(input) {
		if (!input || loading || image) return;
		fail("");
		notify("");
		wait(true);
		try {
			if (
				!["image/jpeg", "image/png", "image/webp"].includes(input.type) ||
				input.size > 2097152
			)
				throw new Error("Choose a JPG, PNG or WebP file up to 2 MB.");
			const bitmap = await createImageBitmap(input);
			if (bitmap.width * bitmap.height > 16000000) {
				bitmap.close();
				throw new Error("Choose a photo under 16 megapixels.");
			}
			show(bitmap);
		} catch (e) {
			fail(
				e.name === "Error" ? e.message : "Couldn’t read this image. Try a different photo.",
			);
		} finally {
			wait(false);
		}
	}
	async function picture(form) {
		const { user: saved } = await api(
			"/users/me/avatar" + (form ? "" : "/default"),
			"PATCH",
			form,
		);
		setUser((previous) => ({ ...previous, profilePic: saved.profilePic }));
		if (form) closeCrop();
		fail("");
		notify(form ? "Photo saved." : "Default photo restored.");
	}
	return (
		<section className="picture-block">
			<h2>Profile photo</h2>
			<div
				className={"photo-area" + (over ? " dragging" : "")}
				onDragOver={(e) => {
					e.preventDefault();
					highlight(true);
				}}
				onDragLeave={() => highlight(false)}
				onDrop={(e) => {
					e.preventDefault();
					highlight(false);
					pick(e.dataTransfer.files[0]);
				}}
			>
				<input
					hidden
					type="file"
					ref={file}
					accept="image/jpeg,image/png,image/webp"
					aria-label="Choose profile photo"
					onChange={(e) => {
						pick(e.target.files[0]);
						e.target.value = "";
					}}
				/>
				<button
					type="button"
					className="portrait"
					ref={trigger}
					disabled={loading}
					onClick={() => file.current.click()}
					aria-label="Choose a new profile photo"
				>
					<Avatar person={user} />
					<span>
						<Camera />
					</span>
				</button>
				<button
					className="choose-photo"
					type="button"
					disabled={loading}
					onClick={() => file.current.click()}
				>
					<ImagePlus />
					{loading ? "Reading…" : custom ? "Change photo" : "Upload photo"}
				</button>
				<small>JPG, PNG or WebP · Up to 2 MB</small>
			</div>
			{custom && (
				<Confirm
					trigger="Restore default"
					title="Restore your default photo?"
					description="Your current photo will be replaced with your initial."
					action={() => picture()}
				/>
			)}
			{error && <p role="alert">{error}</p>}
			{message && <small role="status">{message}</small>}
			{image && <Crop image={image} cancel={closeCrop} save={picture} />}
		</section>
	);
}
