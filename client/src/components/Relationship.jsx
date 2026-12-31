import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, useData } from "../services/api";
import { useApp } from "../context/app";
import { Feedback } from "./Common";
export default function Relationship({ person }) {
	const { socket } = useApp();
	const go = useNavigate();
	const [revision, refresh] = useState(0);
	const result = useData("/connections/status/" + person.publicId, null, revision);
	const [busy, wait] = useState(false);
	const [error, fail] = useState("");
	useEffect(() => {
		const sync = () => refresh((n) => n + 1);
		socket?.on("notifications:updated", sync);
		window.addEventListener("focus", sync);
		return () => {
			socket?.off("notifications:updated", sync);
			window.removeEventListener("focus", sync);
		};
	}, [socket]);
	if (!result.data) return <Feedback {...result} kind="action" />;
	const link = result.data.connection;
	async function act(action) {
		wait(true);
		fail("");
		try {
			if (action === "message") {
				const { conversation } = await api("/conversations", "POST", {
					kind: "direct",
					participants: [person.publicId],
				});
				go("/messages/" + conversation.publicId);
			} else if (action === "connect")
				await api("/connections/request/" + person.publicId, "POST");
			else await api("/connections/" + link.publicId + "/" + action, "PATCH");
		} catch (e) {
			fail(e.message);
		} finally {
			refresh((n) => n + 1);
			wait(false);
		}
	}
	const button = (action, label, primary = true) => (
		<button
			className={primary ? "primary" : ""}
			disabled={busy || result.loading}
			onClick={() => act(action)}
		>
			{label}
		</button>
	);
	return (
		<>
			{link?.status === "accepted" ? (
				button("message", "Message")
			) : link?.status === "pending" ? (
				link.outgoing ? (
					button("cancel", "Cancel connection", false)
				) : (
					<div className="row">
						{button("accept", "Accept connection")}
						{button("reject", "Decline", false)}
					</div>
				)
			) : link?.status === "rejected" ? (
				<p>Connection declined</p>
			) : (
				button("connect", "Connect")
			)}
			{error && <p role="alert">{error}</p>}
		</>
	);
}
