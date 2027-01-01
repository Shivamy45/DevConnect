import { z } from "zod";

export function configurationProblems(env) {
	const errors = new Set();
	const production = env.NODE_ENV === "production";
	if (!["development", "test", "production"].includes(env.NODE_ENV)) errors.add("NODE_ENV");
	if (!/^\d+$/.test(env.PORT ?? "") || Number(env.PORT) < 1 || Number(env.PORT) > 65535)
		errors.add("PORT");
	if (!/^mongodb(?:\+srv)?:\/\/[^\s/]+/.test(env.MONGO_URI ?? "")) errors.add("MONGO_URI");
	for (const key of ["ACCESS_SECRET_KEY", "REFRESH_SECRET_KEY"]) {
		const value = env[key]?.trim();
		if (!value || (production && (Buffer.byteLength(value) < 32 || new Set(value).size < 10)))
			errors.add(key);
	}
	if (env.ACCESS_SECRET_KEY === env.REFRESH_SECRET_KEY) errors.add("REFRESH_SECRET_KEY");
	if (production || env.CLIENT_ORIGIN) {
		const url = URL.parse(env.CLIENT_ORIGIN);
		if (
			!url ||
			url.origin !== env.CLIENT_ORIGIN ||
			!["http:", "https:"].includes(url.protocol) ||
			(production && url.protocol !== "https:")
		)
			errors.add("CLIENT_ORIGIN");
	}
	if (env.TRUST_PROXY_HOPS !== undefined && !/^[0-5]$/.test(env.TRUST_PROXY_HOPS))
		errors.add("TRUST_PROXY_HOPS");
	if (production) {
		for (const key of ["CLOUDINARY_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"])
			if (!env[key]?.trim()) errors.add(key);
	}
	if (env.CLAMAV_SOCKET && !env.CLAMAV_SOCKET.startsWith("/")) errors.add("CLAMAV_SOCKET");
	const emailOptional = env.ALLOW_MISSING_EMAIL === "true";
	if ((production && !emailOptional) || env.SMTP_URL || env.BREVO_API_KEY || (env.MAIL_FROM && !emailOptional)) {
		const url = URL.parse(env.SMTP_URL);
		if (!env.BREVO_API_KEY?.trim() && (!url?.hostname || !["smtp:", "smtps:"].includes(url.protocol)))
			errors.add("SMTP_URL");
		if (!z.email().safeParse(env.MAIL_FROM).success) errors.add("MAIL_FROM");
	}
	if (env.GITHUB_CLIENT_ID || env.GITHUB_CLIENT_SECRET) {
		for (const key of ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET", "CLIENT_ORIGIN"])
			if (!env[key]?.trim()) errors.add(key);
	}
	return [...errors];
}

export function originAllowed(req) {
	const origin = req.headers.origin;
	if (!origin) return req.headers["sec-fetch-site"] !== "cross-site";
	if (origin === process.env.CLIENT_ORIGIN) return true;
	if (process.env.NODE_ENV === "production") return false;
	return origin === (req.socket.encrypted ? "https://" : "http://") + req.headers.host;
}
