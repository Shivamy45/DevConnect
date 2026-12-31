# GitHub integration

## Try the local demo

Run `npm run demo` in server and `npm run dev` in client. Sign in using the [local demo account](../client/README.md#local-demo-accounts). Open Dashboard → Orbit Docs → Repository → Connect GitHub → Connect demo account → Choose a repository. Filter for orbit and link the sample repository. Review commits, pull requests and your profile’s Activity tab. Sync now reloads sample data. No real GitHub requests are made by the demo. Webhook setup is only available outside demo mode.

## Connect a real account

1. Register a [GitHub OAuth App](https://github.com/settings/developers). Use a dedicated app for each environment. Set its callback URL to the browser origin followed by `/settings/github`, for example `http://127.0.0.1:5173/settings/github` locally. Route this path to the SPA. Exclude callback query strings from proxy and analytics logs.
2. Set `CLIENT_ORIGIN` to the exact origin without a trailing slash. Configure `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET` in the server environment. Never use a VITE_ variable for these values. Start the standard backend with a transaction-capable MongoDB deployment. Both GitHub values can be omitted to disable new connections.
3. Sign in to DevConnect. Click your avatar → Edit profile → GitHub. On a phone, use the section dropdown. Select Continue to GitHub and authorize. Open a project you own → Repository and choose a public repository you own. Only one repository is linked per project. Personal repositories are supported. Organization and private repositories are excluded.
4. For automatic updates, open Automatic updates and generate the URL and one-time secret. In GitHub, open the repository's Settings → Webhooks → Add webhook. Use the generated public HTTPS URL and secret, select `application/json`, keep SSL verification enabled and select Pushes, Pull requests and Repositories. The API needs the original body bytes. Route `/api/github/hooks/*` directly to Node before SPA fallback. Payloads over 2 MiB are rejected.
5. Verify the ping, then push to your test repository and check the latest delivery on GitHub. Confirm the team sees the commit and the matching author's public Activity tab updates on reload. Rotate the secret if exposed and immediately update GitHub. Remove the hook in GitHub when unlinking. Disconnect clears the local identity and owned links. Revoke the app separately from GitHub Settings → Applications.

For local testing with ngrok, forward only signed POST requests for the linked project’s webhook path. Keep the API, relay and tunnel running during tests. Disable the hook before closing the tunnel and check its HTTPS URL before reactivating it.

## Local setup alongside the demo

The demo and normal app use separate databases. Keep the demo on port 5173. For this example register an OAuth app with homepage `http://127.0.0.1:5174` and callback `http://127.0.0.1:5174/settings/github`. Use that same host in the browser. Use a separate browser profile or private window so the two local apps do not overwrite each other’s session cookies.

In the existing `server/.env` set the following values, replacing both placeholders locally.

```dotenv
CLIENT_ORIGIN=http://127.0.0.1:5174
GITHUB_CLIENT_ID=replace_with_client_id
GITHUB_CLIENT_SECRET=replace_with_client_secret
```

From the project root in one terminal, with mongod on PATH and Cloudinary configured for registration, run

```sh
cd server
PORT=3015 npm run dev:replica
```

In a second terminal from the project root run

```sh
cd client
npm run build
DEVCONNECT_API=http://127.0.0.1:3015 npm run preview -- --host 127.0.0.1 --port 5174 --strictPort
```

Register a DevConnect account, create a project and follow step 3. This local setup supports OAuth and Sync now. For automatic deliveries, use a public HTTPS environment with a matching CLIENT_ORIGIN and OAuth callback. Generate the webhook URL there. GitHub cannot deliver to a loopback address.

## Data and operational limits

- Session-bound OAuth state expires after ten minutes and is consumed once. A new authorization replaces the previous pending request. The access token is used for identity lookup and is never persisted. Public reads use the server's app credentials. [OAuth flow](https://docs.github.com/en/apps/oauth-apps/building-oauth-apps/authorizing-oauth-apps) and [public API rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).
- GitHub identity is unique by numeric account ID. Public profiles show the linked handle and contributions from public DevConnect projects where the developer is currently an owner or member. Attribution uses GitHub author IDs. Commits deduplicate by SHA and merged pull requests by repository ID and number. Open and unmerged closed requests appear only in the workspace feed.
- Sync replaces the latest 100 default-branch commits and 100 recently updated pull requests per repository. The 52-week calendar counts matching events still present in that window. It is not a complete GitHub history. A repository rename is reflected on the next successful sync. If ownership changes or GitHub reports a private or missing repository, sync removes its link. Until a sync or unlink, cached public data can remain visible.
- [Webhook signatures](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries) are checked against the raw body. Each project stores its own secret and a rolling list of 64 processed sync signatures. Protect database access and backups. Webhooks trigger fresh API reads. Activity is never accepted directly from the webhook body. Failed or competing syncs can require a redelivery or Sync now. There is no background queue.
- Server configuration, live OAuth consent, provider rate limits and public HTTPS webhook delivery require staging verification.

## API

| Method | Path under /api/github | Purpose |
| --- | --- | --- |
| GET | / | Account status, linked project count and availability |
| POST | /connect | Begin authorization |
| POST | /callback | Exchange code and state in the initiating DevConnect session |
| DELETE | / | Disconnect and clear repository imports on owned projects |
| GET | /repositories?page=1 | List owned public repositories, 30 per page |
| GET | /public/:id | Public project repository name or null, available to guests |
| GET | /projects/:id | Team view of imported metadata and activity |
| POST | /projects/:id | Owner links a numeric repository id |
| DELETE | /projects/:id | Owner removes a link |
| POST | /projects/:id/sync | Owner refreshes activity |
| POST | /projects/:id/hook | Owner generates or replaces the webhook secret |
| POST | /hooks/:id | Signed delivery using the project public ID |

## Local verification

| Check | Result | Evidence |
| --- | --- | --- |
| Account flow | PASS | Chrome rendered cancellation, navigated to authorization and returned to the initiating project through a simulated provider. Duplicate account, wrong session and replay requests failed in API tests. |
| Team workspace | PASS | Empty search, link, commit and pull request filters, sync and disconnect worked in Chrome. Owners alone can change links. |
| Profile | PASS | Five sample commits and one merged request appeared in Activity. Private project exclusion and unauthenticated public-link lookup passed API tests. |
| Webhooks | PASS | Production client against a local provider stand-in generated and rotated a secret. Server tests rejected altered signatures and old secrets and skipped repeated signed deliveries. |
| Design and layout | PASS | The Repository tab uses the existing workspace navigation, violet selection and inline actions. Reviewed desktop and phone screens. Checks at 320 and 390 px found no horizontal document overflow. |
| Release | PASS | 50 backend tests, client lint and production build passed. Checked built JS for demo entries and secret names. |
