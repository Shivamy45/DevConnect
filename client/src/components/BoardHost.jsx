import { flushSync } from "react-dom";
import { useEffect, useRef, useState } from "react";
import {
	ArrowRight,
	Pause,
	Play,
	FolderCode,
	UsersRound,
	Columns3,
	MessagesSquare,
	GitBranch,
} from "lucide-react";
import { animateHost } from "../motion/boardHost";
import "../styles/boardHost.css";

const features = [
	["Find a project", "Match your skills to open roles.", FolderCode, "#cbb5ff"],
	["Meet developers", "Connect with future teammates.", UsersRound, "#8de5c9"],
	["Plan a release", "Assign tasks and set milestones.", Columns3, "#ffd095"],
	["Chat with your team", "Share ideas and files in real time.", MessagesSquare, "#ffacc4"],
	["Link GitHub", "Follow commits and pull requests.", GitBranch, "#a4d4ff"],
];

function Board({ index, pose }) {
	const [title, detail, Icon, color] = features[index];
	return (
		<g data-part={pose} transform="translate(330 307)">
			<rect x="-165" y="-60" width="330" height="130" rx="11" fill="#73598b" />
			<rect x="-165" y="-65" width="330" height="130" rx="11" fill={color} />
			<g stroke="none" fill="#211932" textAnchor="middle">
				<Icon
					x="-15"
					y="-48"
					width="30"
					height="30"
					style={{ width: 30, height: 30 }}
					color="#211932"
					strokeWidth="2.3"
				/>
				<text y="14" fontSize="27" letterSpacing="-.9" fontWeight="800">
					{title}
				</text>
				<text y="42" fontSize="16" fontWeight="650">
					{detail}
				</text>
			</g>
		</g>
	);
}

function Portrait() {
	return (
		<g data-part="head">
			<path
				fill="#272137"
				d="M249 145Q212 106 248 80Q232 37 286 42Q299 10 343 32Q393 8 397 53Q451 52 412 119L411 153Z"
			/>
			<path
				fill="#ffb27e"
				d="M261 117C218 95 228 169 268 160Q283 201 331 202Q386 200 397 160C438 162 437 102 399 118L396 75L262 78Z"
			/>
			<path stroke="#bb5f45" strokeWidth="4" d="M246 132l9 9m159-9-9 9" />
			<path
				fill="#272137"
				d="M252 110Q233 88 257 66L283 49L363 40L408 70L404 121L390 119Q379 101 379 77Q342 107 300 83Q271 100 268 120L257 120Z"
			/>
			<path
				fill="#272137"
				d="M247 98Q204 49 271 53Q254 29 250 29Q290 22 299 43Q327 4 359 36Q403 16 402 59Q455 60 408 103"
			/>
			<path
				stroke="#655084"
				strokeWidth="7"
				d="M262 69q20-3 27 3m19-11q17-17 36-11m39 4q11-5 9 7"
			/>
			<path d="M279 109q11-9 24-5m54 0q14-4 23 6" />
			<path
				fill="#ea8064"
				stroke="none"
				d="M265 154a14 7 0 1 0 28 0a14 7 0 1 0-28 0m101 0a14 7 0 1 0 28 0a14 7 0 1 0-28 0"
			/>
			<g fill="#ffedd4" fillOpacity=".35" strokeWidth="5">
				<rect x="263" y="116" width="58" height="39" rx="16" />
				<rect x="339" y="116" width="58" height="39" rx="16" />
				<path fill="none" d="M321 132q9-6 18 0m-88-8 12 4m134 0 11-5" />
			</g>
			<g data-part="eyes" fill="#19142b" stroke="none">
				<ellipse cx="295" cy="135" rx="6" ry="10" />
				<ellipse cx="365" cy="135" rx="6" ry="10" />
				<circle fill="white" cx="297" cy="131" r="2" />
				<circle fill="white" cx="367" cy="131" r="2" />
			</g>
			<path stroke="#c2694d" strokeWidth="3" d="M327 143l-4 10 7 2" />
			<path fill="white" strokeWidth="3.5" d="M310 167Q331 172 350 165Q335 194 310 167Z" />
		</g>
	);
}

function Host({ index }) {
	return (
		<svg
			className="host-scene"
			viewBox="0 0 660 550"
			fill="none"
			stroke="#141020"
			strokeWidth="5"
			strokeLinejoin="round"
			strokeLinecap="round"
			aria-hidden="true"
		>
			<ellipse cx="330" cy="515" rx="305" ry="21" fill="#08070d" stroke="none" />
			<path d="M114 124v34m-17-17h34m397-65v24m-12-12h24" stroke="#bd9dff" />
			<path
				d="M554 112l9 19 18 8-18 8-9 19-8-19-18-8 18-8ZM172 195l6 13 13 6-13 6-6 13-6-13-13-6 13-6Z"
				fill="#ffce89"
				stroke="none"
			/>
			{[-1, 1].map((side) => (
				<g key={side} transform={side === 1 ? "" : "translate(660 0) scale(-1 1)"}>
					{["#594883", "#957ec7", "#655692", "#a893d6"].map((color, i) => (
						<g
							key={color}
							transform={`translate(${568 - i * 18} ${341 + i * 2}) rotate(${-86 + i * 4})`}
						>
							<rect x="-165" y="-65" width="330" height="134" rx="11" fill={color} />
							<path d="M-142 -48H134" stroke="#ffffff55" strokeWidth="4" />
						</g>
					))}
					<path fill="#393354" d="M321 344L415 340L438 481L352 484L330 407L312 410Z" />
					<path d="M409 392l7 57m-55-12 30 7" stroke="#625984" strokeWidth="6" />
					<path fill="#b49bff" d="M351 476L438 468Q445 481 464 487Q480 494 478 516H348Z" />
					<path d="M427 476l-10 8m23-3-10 9" stroke="white" />
					<path fill="#ffecd1" d="M345 504H479V519H345Z" />
				</g>
			))}
			<g transform="translate(551 345) rotate(-78) translate(-330 -307)">
				<Board index={(index + features.length - 1) % features.length} pose="previous" />
			</g>
			<g data-part="body">
				<path
					fill="#7352d2"
					d="M260 241Q211 176 294 178H366Q452 176 400 241L423 361Q346 388 237 361Z"
				/>
				<path
					fill="#9572fa"
					d="M252 225L293 205L330 224L367 205L405 225L416 348Q337 369 243 348Z"
				/>
				<path d="M282 209L330 229L379 209M272 332L289 294H371L388 332" />
				<path stroke="#fff0db" d="M310 232v31m40-31v31" />
				<Portrait />
			</g>
			{[-1, 1].map((side) => (
				<g key={side} data-part={side === 1 ? "rightArm" : "leftArm"}>
					{["#141020", "#835ce5"].map((color, i) => (
						<path key={color} stroke={color} strokeWidth={i ? 46 : 56} />
					))}
				</g>
			))}
			<Board index={index} pose="held" />
			<Board index={(index + 1) % features.length} pose="next" />
			{["leftHand", "rightHand"].map((name) => (
				<g key={name} data-part={name} fill="#ffb27e">
					<path d="M-21 1Q-20-20 0-19Q21-20 22 0V13Q22 23 9 21Q1 28-8 21Q-21 24-21 11Z" />
					<path d="M-8 21V9M9 21V9" strokeWidth="3.5" />
				</g>
			))}
		</svg>
	);
}

export default function BoardHost() {
	const stage = useRef(null),
		motion = useRef(null);
	const [index, setIndex] = useState(0);
	const [paused, pause] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);
	useEffect(() => {
		const controller = animateHost(stage.current, () =>
			flushSync(() => setIndex((i) => (i + 1) % features.length)),
		);
		motion.current = controller;
		return controller.dispose;
	}, []);
	useEffect(() => motion.current.setPaused(paused), [paused]);
	return (
		<section ref={stage} className="board-host" aria-label="Explore DevConnect">
			<Host index={index} />
			<div className="board-controls">
				<button
					type="button"
					aria-label={paused ? "Play feature boards" : "Pause feature boards"}
					onClick={() => pause(!paused)}
				>
					{paused ? <Play /> : <Pause />}
				</button>
				<span aria-live={paused ? "polite" : "off"} className="sr-only">
					{features[index].slice(0, 2).join(". ")}
				</span>
				<div aria-hidden="true">
					{features.map(([title], i) => (
						<i key={title} className={i === index ? "current" : ""} />
					))}
				</div>
				<button type="button" aria-label="Next feature" onClick={() => motion.current.next()}>
					<ArrowRight />
				</button>
			</div>
		</section>
	);
}
