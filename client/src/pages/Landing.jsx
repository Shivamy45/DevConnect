import { Link } from "react-router-dom";
import {
	ArrowRight,
	ArrowUpRight,
	ArrowUp,
	UsersRound,
	Columns3,
	MessagesSquare,
	GitBranch,
	ChevronDown,
} from "lucide-react";
import { useData } from "../services/api";
import { Avatar, Card } from "../components/Common";
import Skeleton from "../components/Skeleton";
import { lazy, Suspense, useEffect, useState } from "react";
import "../styles/landing.css";

const ProjectKnot = lazy(() => import("../components/ProjectKnot"));
const compactIntro = matchMedia("(max-width: 820px), (pointer: coarse) and (max-height: 500px)");

function LandingArtwork({ projects }) {
	const [compact, setCompact] = useState(() => compactIntro.matches);
	useEffect(() => {
		const update = () => setCompact(compactIntro.matches);
		compactIntro.addEventListener("change", update);
		return () => compactIntro.removeEventListener("change", update);
	}, []);
	if (compact) return null;
	return (
		<Suspense fallback={<div className="project-knot" aria-hidden="true" />}>
			<ProjectKnot projects={projects} />
		</Suspense>
	);
}

function Developers() {
	const { data, loading } = useData("/users/search", { sort: "username_asc", limit: 3 });
	const developers = data?.users || [];
	return (
		<section className="landing-split" id="developers">
			<div>
				<h2>Meet the developers</h2>
				<p>
					Looking for someone who knows databases while you build the interface? Check their skills,
					see what they’ve built and send a connection request.
				</p>
				<Link to="/discover?tab=users">
					Browse developers <ArrowRight />
				</Link>
			</div>
			<div className="landing-people" aria-busy={loading}>
				{loading ? (
					<Skeleton kind="rows" count={3} />
				) : developers.length ? (
					developers.map((person) => (
						<Link key={person.publicId} to={"/profile/" + person.username}>
							<Avatar person={person} />
							<div>
								<strong>{person.name || person.username}</strong>
								<small>@{person.username}</small>
								<p>
									{person.skills
										?.slice(0, 3)
										.map(({ skill }) => skill.name)
										.join(" · ") || person.bio}
								</p>
							</div>
							<ArrowUpRight />
						</Link>
					))
				) : (
					<div>
						<h3>Help teammates find you</h3>
						<p>
							Add your strongest skills, the ones you’re learning and a link to your GitHub profile.
						</p>
						<Link to="/signup">
							Create your profile <ArrowRight />
						</Link>
					</div>
				)}
			</div>
		</section>
	);
}

const collaboration = [
	[
		UsersRound,
		"Recruit for a role",
		"List the roles your project needs and the skills for each one. Review requests from interested developers or invite someone directly.",
	],
	[
		Columns3,
		"Plan your first release",
		"Set a milestone, break it into tasks and assign each one to a teammate. The project board shows what’s in progress and what’s done.",
	],
	[
		MessagesSquare,
		"Keep the team in sync",
		"Use the group chat to share files and discuss decisions with everyone on the project. For a quick question, message a connection directly.",
	],
	[
		GitBranch,
		"Follow the code",
		"Link your GitHub repository to the project so teammates can follow repository activity alongside the work they’ve planned.",
	],
];

function Collaboration() {
	return (
		<section className="landing-split" id="collaboration">
			<div>
				<h2>Collaborate in one workspace</h2>
				<p>
					Bring your idea and a rough plan. Once people join, your team has a shared place to divide
					up the work and talk through changes.
				</p>
				<Link to="/signup" state={{ from: "/projects/new" }}>
					Start a project <ArrowRight />
				</Link>
			</div>
			<div className="landing-topics">
				{collaboration.map(([Icon, title, copy], index) => (
					<details key={title} name="collaboration" open={index === 0}>
						<summary>
							<Icon />
							{title}
							<ChevronDown />
						</summary>
						<p>{copy}</p>
					</details>
				))}
			</div>
		</section>
	);
}

function LandingFooter() {
	return (
		<footer className="landing-footer">
			<div className="wrap">
				<div className="footer-columns">
					<div>
						<a className="brand" href="#top">
							<span aria-hidden>&lt;/&gt;</span>DevConnect
						</a>
						<p>Find a team for your next project.</p>
					</div>
					<div>
						<h3>Explore</h3>
						<Link to="/discover?status=OPEN">Open projects</Link>
						<Link to="/discover?tab=users">Developers</Link>
					</div>
					<div>
						<h3>DevConnect</h3>
						<a href="#how-it-works">How it works</a>
						<a href="#collaboration">Collaboration</a>
					</div>
					<div>
						<h3>Account</h3>
						<Link to="/login">Log in</Link>
						<Link to="/signup">Sign up</Link>
					</div>
				</div>
				<div className="footer-end">
					<span>© {new Date().getFullYear()} DevConnect</span>
					<a href="#top">
						Back to top <ArrowUp />
					</a>
				</div>
			</div>
		</footer>
	);
}

export default function Landing() {
	const { data, loading } = useData("/projects/search", {
		status: "OPEN",
		sort: "newest",
		limit: 3,
	});
	const projects = data?.projects || [];
	return (
		<>
			<main className="landing wrap" id="top">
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
					<LandingArtwork projects={projects} />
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
				<Developers />
				<Collaboration />
				<section className="landing-guide" id="how-it-works">
					<h2>How it works</h2>
					<ol>
						<li>
							<h3>Share your skills</h3>
							<p>
								Choose your experience level and what you want to learn. DevConnect uses both to
								suggest collaborators.
							</p>
							<Link to="/signup">
								Set up your profile <ArrowRight />
							</Link>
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
							<Link to="/signup" state={{ from: "/projects/new" }}>
								Create a project <ArrowRight />
							</Link>
						</li>
					</ol>
				</section>
			</main>
			<LandingFooter />
		</>
	);
}
