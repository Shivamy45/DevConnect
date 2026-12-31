# DevConnect web client

Run `npm ci` and `npm run dev` in this directory. The Vite server proxies /api and /socket.io to http://127.0.0.1:3000. Set DEVCONNECT_API before starting Vite to change that target. For account and team actions start the [backend](../server/BACKEND.md) and reload the browser.

## Local demo accounts

From the server directory, run `npm run demo` with mongod on PATH. In a second terminal run `npm run dev` in client. Reload the page if Vite was already running. The demo binds to loopback on port 3000 and creates a disposable MongoDB replica on port 27978. Stop the demo with Ctrl+C. Every restart creates a fresh database. Do not enter personal data. Cloud storage is simulated locally and email recovery is disabled.

| Account | Password | Starting point |
| --- | --- | --- |
| demo@example.com | Demo1234! | Maya owns Orbit Docs and has an invitation to Pulseboard |
| teammate@example.com | Demo1234! | Arjun owns Pulseboard. Open this account in a private window to test invitations |

The demo uses the normal authentication and permission checks. The standard backend entry point never loads the seed script. The static preview below is also available without any server.

## Sample directory

The development server detects API availability on page load. If it is offline, discovery uses nine sample projects and nine developers. When connected, each directory uses sample records only if its unfiltered query is empty or the service is unavailable. The check is cached for 30 seconds and invalidated after project creation or registration. Search, status filters, sort, profiles and browser bookmarks work in the preview. No fixture writes to MongoDB. The sample project and developer pages omit application and connection actions.

Use `npm run build` and publish only `dist/`. The Vite build removes the development import, and a build guard rejects any JavaScript chunk containing src/services/samples.js. Route /api and WebSocket upgrades under /socket.io to the backend before applying the SPA fallback to index.html. Production uses the live directory, including empty results and error states.

Saved items are local to the browser and shared by accounts on that browser. Only public record IDs are stored. Use the bookmark button to remove an item.

## Management screens

Use My projects → a project you own → Manage team to invite developers, review invitations, remove members or delete a project. Full teams can mark the project complete. Edit project manages reserved roles and weighted skills. Open your avatar → Edit profile to manage your profile, photo, skills, GitHub, security, sessions and deletion.

## Dashboard and project boards

Sign in and open Dashboard → Orbit Docs in the local demo. Drag a task between columns or open it and change Status. Owners can create milestones, link tasks and remove items. Click the header avatar, then Edit profile to open account settings. The 52-week activity calendar uses public DevConnect work. No external account is required.

## Phase 2 GitHub integration

See the [GitHub setup and verification guide](../docs/GITHUB.md) for local simulation, real OAuth, webhooks and contribution limits.
