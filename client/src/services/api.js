import axios from "axios";
import { useEffect, useState } from "react";
const http = axios.create({ baseURL: "/api", timeout: 12000 });
let previewStatus;
export function environment() {
	if (!import.meta.env.DEV) return Promise.resolve({ online: true });
	previewStatus ??= fetch("/__dev/status")
		.then((r) => r.json())

		.catch(() => ({ online: true }));
	return previewStatus;
}
export async function online() {
	return (await environment()).online;
}
let refreshing;
export async function refresh() {
	refreshing ??= http.post("/auth/refresh").finally(() => {
		refreshing = null;
	});
	return refreshing;
}
export async function api(path, method = "GET", body) {
	const send = () => http.request({ url: path, method, data: body });
	try {
		const response = await send().catch(async (err) => {
			if (
				path === "/auth/logout" ||
				err.response?.status !== 401 ||
				(path.startsWith("/auth/") && path !== "/auth/me")
			)
				throw err;
			try {
				await refresh();
			} catch {
				window.dispatchEvent(new Event("session-ended"));
				throw err;
			}
			return send();
		});
		if (!response.data.success) throw new Error();
		if (samples && method === "POST" && ["/projects", "/auth/register"].includes(path))
			(await samples()).clearPreview();
		return response.data.data;
	} catch (err) {
		const data = err.response?.data;
		const error = new Error(
			data?.errors?.[0]?.message ||
				data?.message ||
				"Couldn’t reach DevConnect. Check your connection and try again.",
		);
		error.status = err.response?.status;
		throw error;
	}
}
export const samples = import.meta.env.DEV ? () => import("./samples.js") : null;
// All role editors on a page share the same public catalog.
let catalog;
function loadData(path, payload) {
	if (path !== "/skills" || payload) return api(path, payload ? "POST" : "GET", payload);
	catalog ??= api(path).catch((error) => {
		catalog = null;
		throw error;
	});
	return catalog;
}
export function useData(path, body, version = 0) {
	const key = JSON.stringify([path, body, version]);
	const [result, set] = useState({});
	useEffect(() => {
		if (!path) return;
		let active = true;
		const [, payload] = JSON.parse(key);
		Promise.resolve()
			.then(() => active && loadData(path, payload))
			.then(
				(data) => {
					if (active) set({ key, data });
				},
				(error) => {
					if (active) set({ key, error });
				},
			);
		return () => {
			active = false;
		};
	}, [path, key]);
	return result.key === key
		? result
		: {
				loading: !!path,
				data:
					result.key && JSON.parse(result.key)[0] === path && !body ? result.data : undefined,
			};
}
