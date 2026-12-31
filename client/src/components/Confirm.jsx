import { useId, useRef, useState } from "react";
import { Submit } from "./Common";

export default function Confirm({ trigger, title, description, action, children, danger = true }) {
	const dialog = useRef(null);
	const id = useId();
	const [version, reset] = useState(0);
	return (
		<>
			<button
				type="button"
				className={danger ? "warn" : ""}
				onClick={(event) => {
					const from = event.currentTarget.getBoundingClientRect();
					const panel = dialog.current;
					panel.showModal();
					if (!panel.animate || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
					const to = panel.getBoundingClientRect();
					const x = from.left + from.width / 2 - to.left - to.width / 2;
					const y = from.top + from.height / 2 - to.top - to.height / 2;
					panel.animate(
						[
							{ opacity: 0, transform: `translate(${x}px, ${y}px) scale(.4)` },
							{ opacity: 1, transform: "none" },
						],
						{ duration: 300, easing: "cubic-bezier(.17,.85,.25,1)" },
					);
				}}
			>
				{trigger}
			</button>
			<dialog ref={dialog} aria-labelledby={id} onClose={() => reset((v) => v + 1)}>
				<h2 id={id}>{title}</h2>
				<p>{description}</p>
				<Submit
					key={version}
					danger={danger}
					label={trigger}
					action={async (body) => {
						await action(body);
						dialog.current?.close();
					}}
				>
					{children}
					<button type="button" onClick={() => dialog.current.close()}>
						Cancel
					</button>
				</Submit>
			</dialog>
		</>
	);
}
