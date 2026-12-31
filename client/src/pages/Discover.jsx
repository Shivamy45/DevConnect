import MatchPanel from "../components/MatchPanel";
import { useReflow } from "../motion/navigation";
import Choice from "../components/Choice";
import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
	Search,
	SlidersHorizontal,
	ArrowDownWideNarrow,
	Bookmark,
	Users,
	Folder,
	Plus,
	X,
} from "lucide-react";
import { samples, useData, api } from "../services/api";
import { useApp } from "../context/app";
import { Card, Pager, Feedback } from "../components/Common";

function useDirectory(kind, saved, viewer) {
	const [local, set] = useState(null);
	useEffect(() => {
		let active = true;
		if (!samples) return;
		samples()
			.then((m) => m.preview())
			.then((data) => {
				if (active) set(data);
			});
		return () => {
			active = false;
		};
	}, [viewer]);
	const [records, store] = useState(null);
	const ids = saved.join(",");
	useEffect(() => {
		if (kind !== "saved" || (samples && !local)) return;
		let active = true;
		Promise.all(
			ids
				.split(",")
				.filter(Boolean)
				.map(async (id) => {
					try {
						const sample = [...(local?.projects || []), ...(local?.users || [])].find(
							(x) => x.publicId === id,
						);
						if (sample) return sample;
						if (!/^(USR|PRJ)_[\w-]{12}$/.test(id)) return null;
						if (id.startsWith("PRJ_")) return (await api("/projects/" + id)).project;
						return (await api("/users/" + id)).user;
					} catch (e) {
						if ([403, 404].includes(e.status)) return null;
						throw e;
					}
				}),
		)
			.then((rows) => {
				if (active) store({ ids, rows: rows.filter(Boolean) });
			})
			.catch((error) => {
				if (active) store({ ids, error });
			});
		return () => {
			active = false;
		};
	}, [kind, ids, local]);
	return {
		checking: !!samples && !local,
		local: kind === "saved" ? (records?.ids === ids ? records.rows : null) : local?.[kind],
		error: kind === "saved" && records?.ids === ids ? records.error : null,
	};
}
export default function Discover() {
	const { user, saved } = useApp();
	const [params, set] = useSearchParams();
	const kind = ["users", "saved"].includes(params.get("tab"))
		? params.get("tab")
		: "projects";
	const people = kind === "users",
		bookmarks = kind === "saved";
	const q = params.get("q") || "",
		status = people || bookmarks ? "" : params.get("status") || "",
		page = Number(params.get("page")) || 1;
	const grid = useReflow();
	const [expanded, expand] = useState(null);
	const [filters, show] = useState(!!status);
	const [search, find] = useState(q);
	const { checking, local, error } = useDirectory(kind, saved, user?.publicId);
	const personalized = !!user && !local && !bookmarks;
	const ordinary = people ? ["username_asc", "username_desc"] : ["newest", "oldest"];
	const requested = params.get("sort");
	const sort = ordinary.includes(requested)
		? requested
		: personalized
			? requested === "recommended" ? "recommended" : "best_match"
			: ordinary[0];
	function update(changes) {
		const next = new URLSearchParams(params);
		next.delete("page");
		for (const [k, v] of Object.entries(changes))
			if (v) next.set(k, v);
			else next.delete(k);
		set(next, { replace: true });
	}
	const recommended = sort === "recommended";
	const mode =
		people && ["mentorship", "exchange"].includes(params.get("mode"))
			? params.get("mode")
			: "collaboration";
	const showMode = people && personalized;
	const request = useData(
		user === undefined || checking || local || bookmarks
			? null
			: recommended
				? "/recommendations/" +
					(people ? "developers" : "projects") +
					(people ? "?mode=" + mode + "&limit=12&page=" : "?limit=12&page=") +
					page
				: "/" + kind + "/search",
		recommended
			? null
			: {
					page,
					limit: 12,
					sort,
					mode: people ? mode : undefined,
					q: q || undefined,
					status: status || undefined,
				},
	);
	let rows = request.data?.items || request.data?.[kind] || [];
	if (local) {
		rows = local.filter(
			(item) =>
				(!status || item.status === status) &&
				[
					item.title,
					item.description,
					item.name,
					item.username,
					item.bio,
					item.owner?.username,
					...(item.requiredSkills || item.skills || []).map((s) => (s.skill || s).name),
				]
					.join(" ")
					.toLowerCase()
					.includes(q.toLowerCase()),
		);
		if (sort === "oldest") rows.reverse();
		if (people)
			rows.sort(
				(a, b) => a.username.localeCompare(b.username) * (sort === "username_desc" ? -1 : 1),
			);
	}
	const demo = import.meta.env.DEV && (bookmarks ? local?.some((x) => x.sample) : !!local);
	const loading = user === undefined || checking || request.loading || (bookmarks && !local && !error);
	return (
		<>
			<section className="hero">
				<div className="wrap">
					<h1>Discover</h1>
					<p>Find your next project or the people to build it with.</p>
					<form
						role="search"
						className="search row"
						onSubmit={(e) => {
							e.preventDefault();
							update({ q: search.trim(), sort: recommended ? "" : sort });
						}}
					>
						<Search />
						<input
							aria-label="Search directory"
							type="search"
							maxLength={40}
							value={search}
							placeholder={
								people
									? "Search developers…"
									: bookmarks
										? "Search saved items…"
										: "Search projects…"
							}
							onChange={(e) => {
								find(e.target.value);
								if (!e.target.value && q) update({ q: "" });
							}}
						/>
						{search ? <button aria-label="Search">Search</button> : <kbd>/</kbd>}
					</form>
				</div>
			</section>
			<main className="wrap">
				<div className="toolbar">
					<div className="tabs">
						{[
							["projects", "Projects", Folder],
							["users", "Developers", Users],
							["saved", "Saved", Bookmark],
						].map(([id, name, Icon]) => (
							<button
								key={id}
								aria-pressed={kind === id}
								onClick={() => {
									show(false);
									find("");
									set({ tab: id });
								}}
							>
								<Icon />
								{name}
							</button>
						))}
					</div>
					<div className="row tools">
						{!people && !bookmarks && (
							<button
								aria-expanded={filters}
								className={status ? "active" : ""}
								onClick={() => show(!filters)}
							>
								<SlidersHorizontal />
								Filters{status ? " (1)" : ""}
							</button>
						)}
						{!bookmarks && (
							<Choice
								compact
								icon={<ArrowDownWideNarrow />}
								label="Sort results"
								value={sort}
								options={[
									...(people
										? [
												["username_asc", "Username A-Z"],
												["username_desc", "Username Z-A"],
											]
										: [
												["newest", "Newest"],
												["oldest", "Oldest"],
											]),
									...(user && !demo
										? [
												["best_match", "Best match"],
												["recommended", "For you"],
											]
										: []),
								]}
								onChange={(value) => {
									if (value === "recommended") {
										find("");
										show(false);
										set({ tab: kind, sort: value });
									} else update({ sort: value });
								}}
							/>
						)}
						<Link className="button primary" to="/projects/new">
							<Plus />
							New project
						</Link>
					</div>
				</div>
				<div className={user ? "discovery-layout" : undefined}>
					{user && <MatchPanel key={user.publicId} mode={people ? mode : "collaboration"} />}
					<div className="directory-results">
						{filters && (
							<div className="row filter">
								{[
									["", "All projects"],
									["OPEN", "Open to join"],
									["IN_PROGRESS", "In progress"],
									["COMPLETED", "Completed"],
								].map(([v, name]) => (
									<button
										key={v}
										aria-pressed={status === v}
										onClick={() => update({ status: v, sort: recommended ? null : sort })}
									>
										{name}
									</button>
								))}
							</div>
						)}
						<div className="meta row">
							{showMode && (
								<Choice
									compact
									label="Match type"
									value={mode}
									options={[
										["collaboration", "Collaboration"],
										["mentorship", "Find a mentor"],
										["exchange", "Skill exchange"],
									]}
									onChange={(value) => update({ mode: value })}
								/>
							)}
							{personalized && ["ADD_SKILLS", "ADD_LEARNING_GOALS"].includes(request.data?.matching?.reason) && (
								<Link to="/settings/skills">
									{request.data.matching.reason === "ADD_SKILLS"
										? "Add skills to see match percentages"
										: "Add learning goals to see matches for this mode"}
								</Link>
							)}
							{demo && (
								<small>
									Local preview · Sample {bookmarks ? "data" : people ? "developers" : "projects"}
								</small>
							)}
							{q && (
								<button
									onClick={() => {
										find("");
										update({ q: "" });
									}}
								>
									“{q}” <X />
								</button>
							)}
						</div>
						{loading || request.error || error ? (
							<Feedback kind="cards" loading={loading} error={error || request.error} />
						) : rows.length ? (
							<div className="grid-list" ref={grid}>
								{rows.map((item) => (
									<Card
										key={item.publicId}
										item={item}
										expanded={expanded === item.publicId}
										onExpand={() => expand(expanded === item.publicId ? null : item.publicId)}
									/>
								))}
							</div>
						) : (
							<Feedback>
								{bookmarks && !q ? (
									"Bookmark projects or developers to keep them on this browser."
								) : recommended ? (
									<Link to="/settings/skills">No matches yet. Update your skills</Link>
								) : (
									<>
										No results.{" "}
										<button
											onClick={() => {
												set({ tab: kind });
												find("");
											}}
										>
											Clear search and filters
										</button>
									</>
								)}
							</Feedback>
						)}
						<Pager
							pagination={request.data?.pagination}
							change={(page) => {
								update({ page });
								window.scrollTo(0, 0);
							}}
						/>
					</div>
				</div>
			</main>
		</>
	);
}
