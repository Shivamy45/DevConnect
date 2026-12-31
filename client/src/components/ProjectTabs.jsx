import { Link } from "react-router-dom";
import { LayoutPanelTop, Columns3, Flag, GitBranch, MessageSquare, Users } from "lucide-react";
import "../styles/workspace.css";

export default function ProjectTabs({ id, active, owner }) {
	const path = "/projects/" + id;
	const tabs = [
		["Overview", path, LayoutPanelTop],
		["Board", path + "/board", Columns3],
		["Milestones", path + "/board?view=milestones", Flag],
		["Repository", path + "/board?view=repository", GitBranch],
		["Team chat", "/messages/" + id, MessageSquare],
	];
	if (owner) tabs.push(["Manage team", path + "/team", Users]);
	return (
		<div role="navigation" aria-label="Project" className="work-tabs project-tabs">
			{tabs.map(([label, to, Icon]) => (
				<Link key={label} aria-current={active === label ? "page" : undefined} to={to}>
					<Icon />
					{label}
				</Link>
			))}
		</div>
	);
}
