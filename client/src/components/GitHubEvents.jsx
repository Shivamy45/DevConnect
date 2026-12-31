import { GitCommitHorizontal, GitMerge, GitPullRequest, ExternalLink } from "lucide-react";
import "../styles/github.css";
export function Events({ events, demo, showRepo = false }) {
	return (
		<div className="gh-events">
			{events.map((e) => {
				const Icon =
					e.type === "commit"
						? GitCommitHorizontal
						: e.state === "merged"
							? GitMerge
							: GitPullRequest;
				const label = e.type === "commit" ? e.key.slice(0, 7) : "#" + e.key + " · " + e.state;
				const content = (
					<>
						<Icon />
						<div className="grow">
							<b>{e.title}</b>
							<small>
								{showRepo ? e.fullName : e.author ? "@" + e.author : "Unknown author"} ·{" "}
								{label}
							</small>
						</div>
						<time dateTime={e.date}>{new Date(e.date).toLocaleDateString()}</time>
					</>
				);
				const key = e.fullName + e.type + e.key;
				return demo ? (
					<div className="row work-line" key={key}>
						{content}
					</div>
				) : (
					<a
						className="row work-line"
						key={key}
						href={"https://github.com/" + e.fullName + "/" + e.type + "/" + e.key}
						target="_blank"
						rel="noreferrer"
					>
						{content}
						<ExternalLink />
					</a>
				);
			})}
		</div>
	);
}
