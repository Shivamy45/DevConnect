import { useData } from "../services/api";
import { Plus, X } from "lucide-react";
import Choice from "./Choice";

const levels = [
	["BEGINNER", "Beginner"],
	["INTERMEDIATE", "Intermediate"],
	["ADVANCED", "Advanced"],
];
export default function Skills({ rows, setRows, weighted = false, heading }) {
	const { data, error } = useData("/skills");
	function patch(key, changes) {
		setRows(rows.map((r) => (r.key === key ? { ...r, ...changes } : r)));
	}
	return (
		<fieldset className="skills">
			<legend>{heading}</legend>
			{error && <p role="alert">{error.message}</p>}
			{rows.map((row, i) => (
				<div className={"skill-line" + (weighted ? " weighted" : "")} key={row.key}>
					<Choice
						label="Skill"
						value={row.id || ""}
						options={(data?.skills || [])
							.concat(
								row.id && !data?.skills.some((s) => s.publicId === row.id)
									? [{ publicId: row.id, name: row.name }]
									: [],
							)
							.filter((s) => !rows.some((r) => r.key !== row.key && r.id === s.publicId))
							.map((s) => [s.publicId, s.name])}
						onChange={(id) =>
							patch(row.key, {
								id,
								name: data?.skills.find((s) => s.publicId === id)?.name ?? row.name,
							})
						}
					/>
					<Choice
						label="Level"
						value={row.level}
						options={levels}
						onChange={(level) => patch(row.key, { level })}
					/>
					{weighted && (
						<Choice
							label="Weight"
							value={String(row.weight)}
							options={[1, 2, 3, 4, 5].map((n) => [String(n), String(n)])}
							onChange={(weight) => patch(row.key, { weight: Number(weight) })}
						/>
					)}
					<button
						type="button"
						aria-label={"Remove skill " + (row.name || i + 1)}
						className="icon"
						onClick={() => setRows(rows.filter((r) => r.key !== row.key))}
					>
						<X />
					</button>
				</div>
			))}
			<button
				type="button"
				disabled={rows.length >= (weighted ? 10 : 30)}
				onClick={() =>
					setRows([
						...rows,
						{ key: crypto.randomUUID(), name: "", level: "INTERMEDIATE", weight: 1 },
					])
				}
			>
				<Plus />
				Add skill
			</button>
		</fieldset>
	);
}
