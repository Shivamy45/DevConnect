export default function Skeleton({ kind = "detail", count }) {
	const size = count ?? { action: 1, cards: 6, rows: 5, bubbles: 5, detail: 1 }[kind];
	return (
		<div
			className={"skeleton " + kind + (kind === "cards" ? " grid-list" : "")}
			role="status"
			aria-label="Loading"
		>
			{Array.from({ length: size }, (_, i) => (
				<div key={i} className="placeholder" aria-hidden="true">
					<i />
					<span />
					<span />
					{kind === "detail" && (
						<>
							<span />
							<span />
						</>
					)}
				</div>
			))}
		</div>
	);
}
