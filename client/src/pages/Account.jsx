import { lazy, Suspense, useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { api } from "../services/api";
import { useApp } from "../context/app";
import { Submit } from "../components/Common";

const BoardHost = lazy(() => import("../components/BoardHost"));

export function Account({ mode }) {
	const { setUser, demo } = useApp(),
		go = useNavigate(),
		{ state } = useLocation();
	const [visible, reveal] = useState(false);
	const title = {
		login: "Log in",
		signup: "Create account",
		forgot: "Send reset code",
		reset: "Reset password",
	}[mode];
	const split = mode === "login" || mode === "signup";
	const target = state?.from || "/";
	async function submit(body) {
		const path = {
			login: "login",
			signup: "register",
			forgot: "forgot-password",
			reset: "reset-password",
		}[mode];
		const data = await api("/auth/" + path, "POST", body);
		if (mode === "forgot") {
			go("/reset", { state: { sent: true } });
			return;
		}
		if (mode === "reset") {
			setUser(null);
			go("/login", { state: { reset: true } });
			return;
		}
		setUser(data.user);
		go(target, { replace: true });
	}
	return (
		<main className="wrap account-form" data-split={split ? mode : undefined}>
			{split && (
				<Suspense fallback={<div aria-hidden="true" />}>
					<BoardHost />
				</Suspense>
			)}
			<div className="narrow">
				{split && (
					<div className="auth-tabs" data-mode={mode}>
						<Link state={state} aria-current={mode === "login" ? "page" : undefined} to="/login">
							Log in
						</Link>
						<Link state={state} aria-current={mode === "signup" ? "page" : undefined} to="/signup">
							Sign up
						</Link>
					</div>
				)}
				<h1>{title}</h1>
				{state?.sent && <p>If your account exists, check your email for a reset code.</p>}
				{state?.reset && <p>Password updated. Log in again.</p>}
				{import.meta.env.DEV && demo && mode === "login" && (
					<p className="note">
						Local demo
						<br />
						demo@example.com · Demo1234!
					</p>
				)}
				<Submit action={submit} label={title}>
					{mode === "signup" && (
						<label>
							Full name
							<input name="name" required minLength="3" maxLength="50" autoComplete="name" />
						</label>
					)}
					{mode === "reset" ? (
						<label>
							Reset code
							<input name="token" required autoComplete="one-time-code" />
						</label>
					) : (
						<label>
							Email
							<input type="email" autoComplete="email" required name="email" />
						</label>
					)}
					{mode !== "forgot" && (
						<div className="password-field">
							<label htmlFor="auth-password">
								{mode === "reset" ? "New password" : "Password"}
							</label>
							<div className="password-input">
								<input
									id="auth-password"
									type={visible ? "text" : "password"}
									aria-describedby={mode !== "login" ? "password-help" : undefined}
									autoComplete={mode === "login" ? "current-password" : "new-password"}
									name={mode === "reset" ? "newPassword" : "password"}
									minLength="8"
									maxLength="64"
									required
								/>
								<button
									type="button"
									className="icon"
									aria-label={visible ? "Hide password" : "Show password"}
									onClick={() => reveal(!visible)}
								>
									{visible ? <EyeOff /> : <Eye />}
								</button>
							</div>
							{mode !== "login" && (
								<small id="password-help">
									Use 8–64 characters with upper and lowercase letters, a digit and a symbol from
									!@#$%^&*.
								</small>
							)}
						</div>
					)}
				</Submit>
				<div className="stack">
					{mode === "login" && <Link to="/forgot">Forgot password?</Link>}
					{mode !== "login" && mode !== "signup" && (
						<Link state={state} to="/login">
							Back to login
						</Link>
					)}
				</div>
			</div>
		</main>
	);
}
