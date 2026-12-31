import { useId, useRef, useState } from "react";
import { Submit } from "./Common";

export default function Confirm({
	trigger,
	title,
	description,
	action,
	children,
	danger = true,
}) {
	const dialog = useRef(null);
	const id = useId();
	const [version, reset] = useState(0);
	return (
		<>
			<button
				type="button"
				className={danger ? "warn" : ""}
				onClick={() => dialog.current.showModal()}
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
