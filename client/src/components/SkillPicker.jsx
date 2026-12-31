import { useId, useState } from "react";
import { ChevronDown, X } from "lucide-react";
import { useData } from "../services/api";
export default function SkillPicker({ skills, setSkills }) {
	const { data, error } = useData("/skills");
	const [q, search] = useState("");
	const [open, show] = useState(false);
	const [active, set] = useState(0);
	const id = useId();
	const options = (data?.skills || []).filter(
		(s) =>
			!skills.some((x) => x.publicId === s.publicId) &&
			s.name.toLowerCase().includes(q.trim().toLowerCase()),
	);
	function choose(skill) {
		if (!skill) return;
		setSkills([...skills, skill]);
		search("");
		set(0);
		show(false);
	}
	return (
		<div
			className="skill-picker"
			onBlur={(e) => {
				if (!e.currentTarget.contains(e.relatedTarget)) show(false);
			}}
		>
			<label htmlFor={id}>Required skills</label>
			{!!skills.length && (
				<div className="tags">
					{skills.map((s) => (
						<button
							key={s.publicId}
							type="button"
							aria-label={"Remove " + s.name}
							onClick={() => setSkills(skills.filter((x) => x !== s))}
						>
							{s.name}
							<X />
						</button>
					))}
				</div>
			)}
			<div className="picker-input">
				<input
					id={id}
					role="combobox"
					aria-expanded={open}
					aria-autocomplete="list"
					aria-controls={id + "-options"}
					aria-activedescendant={open && options[active] ? id + active : undefined}
					placeholder={skills.length === 10 ? "10 skills selected" : "Find a skill…"}
					disabled={skills.length >= 10}
					value={q}
					onFocus={() => show(true)}
					onClick={() => show(true)}
					onChange={(e) => {
						search(e.target.value);
						show(true);
						set(0);
					}}
					onKeyDown={(e) => {
						if (e.key === "Escape") {
							show(false);
							search("");
							set(0);
						}
						if (e.key === "Enter") {
							e.preventDefault();
							if (open) choose(options[active]);
							else show(true);
						}
						if (["ArrowDown", "ArrowUp"].includes(e.key)) {
							e.preventDefault();
							show(true);
							const next = Math.max(
								0,
								Math.min(options.length - 1, active + (e.key === "ArrowDown" ? 1 : -1)),
							);
							set(next);
							document.getElementById(id + next)?.scrollIntoView({ block: "nearest" });
						}
					}}
				/>
				<ChevronDown />
				{open && (
					<div
						className="choices"
						role="listbox"
						id={id + "-options"}
						aria-label="Available skills"
					>
						{options.map((s, i) => (
							<div
								className="choice-item"
								key={s.publicId}
								role="option"
								aria-selected={active === i}
								id={id + i}
								onMouseDown={(e) => e.preventDefault()}
								onClick={() => choose(s)}
							>
								{s.name}
							</div>
						))}
						{!options.length && (
							<p>
								{error?.message ||
									(!data ? "Loading skills…" : "No matching skill. Choose a catalog entry.")}
							</p>
						)}
					</div>
				)}
			</div>
			{q && <small role="alert">Select an option or clear the search before saving.</small>}
			<input type="hidden" name="skillQuery" value={q} />
		</div>
	);
}
