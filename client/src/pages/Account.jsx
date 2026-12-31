import Flight from "../components/Flight";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { api } from "../services/api";
import { useApp } from "../context/app";
import { Submit } from "../components/Common";

export function Account({ mode }) {
	const { setUser, demo } = useApp(),
		go = useNavigate(),
		{ state } = useLocation();
	const title = {
		login: "Log in",
		signup: "Create account",
		forgot: "Send reset code",
		reset: "Reset password",
	}[mode];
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
		<main className="wrap account-form">
			<div className="auth-art" aria-hidden="true">
				<Flight account />
			</div>
			<div className="narrow">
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
						<label>
							{mode === "reset" ? "New password" : "Password"}
							<input
								type="password"
								autoComplete={mode === "login" ? "current-password" : "new-password"}
								name={mode === "reset" ? "newPassword" : "password"}
								minLength="8"
								maxLength="64"
								required
							/>
							{mode !== "login" && (
								<small>
									Use 8–64 characters with upper and lowercase letters, a digit and a symbol
									from !@#$%^&*.
								</small>
							)}
						</label>
					)}
				</Submit>
				<div className="stack">
					{mode === "login" && <Link to="/forgot">Forgot password?</Link>}
					<Link state={state} to={mode === "login" ? "/signup" : "/login"}>
						{mode === "login" ? "Create an account" : "Back to login"}
					</Link>
				</div>
			</div>
		</main>
	);
}
