export function networkPath(user, view = "connections", page = 1) {
	const query = new URLSearchParams({ tab: "network", view });
	if (page > 1) query.set("page", page);
	return "/profile/" + user.username + "?" + query;
}
