import { Link } from "react-router-dom";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { useData } from "../services/api";
import { Card } from "../components/Common";
import ProjectKnot from "../components/ProjectKnot";
import "../styles/landing.css";

export default function Landing() {
	const { data, loading } = useData("/projects/search", {
		status: "OPEN",
		sort: "newest",
		limit: 3,
	});
	const projects = data?.projects || [];
	return (
		<main className="landing wrap">
			<section className="landing-intro">
				<div>
					<h1>
						Find your crew.
						<br />
						<em>Build together.</em>
					</h1>
					<p>
						Join a project that needs your skills, or find developers to build your idea with you.
					</p>
					<div className="row">
						<Link className="button primary" to="/signup">
							Get started <ArrowRight />
						</Link>
						<Link className="button" to="/discover">
							Explore projects
						</Link>
					</div>
				</div>
				<ProjectKnot projects={projects} />
			</section>
			{(projects.length > 0 || loading) && (
				<section className="landing-projects">
					<div className="row">
						<h2 className="grow">Open projects</h2>
						<Link className="row" to="/discover?status=OPEN">
							View all <ArrowUpRight />
						</Link>
					</div>
					<div className="grid-list" aria-busy={loading}>
						{projects.map((item) => (
							<Card key={item.publicId} item={item} />
						))}
					</div>
				</section>
			)}
			<section className="landing-guide" id="how-it-works">
				<h2>How it works</h2>
				<ol>
					<li>
						<h3>Share your skills</h3>
						<p>
							Choose your experience level and what you want to learn. DevConnect uses both to
							suggest collaborators.
						</p>
					</li>
					<li>
						<h3>Find the right role</h3>
						<p>
							Compare your skills with open roles, then send the team a note about what you’d like
							to work on.
						</p>
						<Link to="/discover">
							Browse projects <ArrowRight />
						</Link>
					</li>
					<li>
						<h3>Start building</h3>
						<p>
							Plan milestones, move tasks across your board and talk with teammates in the project
							chat.
						</p>
						<Link to="/signup">
							Create an account <ArrowRight />
						</Link>
					</li>
				</ol>
			</section>
		</main>
	);
}
