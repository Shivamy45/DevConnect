# Running the backend

Run these commands from the server directory with Node 22.18 or newer, dependencies installed with `npm ci` and mongod on PATH. Local checks used Node 26 and MongoDB 8.

- `npm test` starts an isolated single-node replica set and removes its temporary database on completion. Cloudinary is mocked.
- `npm run dev:replica` starts the API with a separate local database in `.local-mongo/` on 127.0.0.1 port 27119. It sets development mode, overrides MONGO_URI, binds to loopback and generates fresh session keys on every run. Cloudinary and SMTP still use your configured providers. The first run starts empty. Stop it with Ctrl+C. Use only on a trusted development machine.
- `npm run dev` and `npm start` use MONGO_URI. Use a replica set or a transaction-capable cluster. Startup checks the database topology and initializes indexes before listening. Standalone MongoDB is rejected.

## Production

Use [.env.example](.env.example). Set NODE_ENV explicitly. Run `npm run check:env` to check production settings without opening network connections. Run `npm ci --omit=dev` and `npm start` on the deployment host. Bind HOST to a private interface if the default loopback bind cannot reach the proxy. Only the proxy should accept public traffic.

## Upgrading an existing database

Sessions created before session IDs were introduced require a fresh login. Access tokens expire after 15 minutes. Each authenticated request checks the session ID. Revocation invalidates access and refresh tokens for that device.

New connection and pending collaboration records use unique indexes on pairKey and on projectId plus candidateId respectively. Older records without these fields are outside the partial indexes. Service lookups still check them. Review existing duplicates before backfilling keys. No historical records are automatically merged or deleted on startup.

## Project behavior

Public details allow anonymous access. Private details allow the owner and current members. Unlisted details retain owner-only access. Search returns public projects.

The owner counts toward capacity. Filling the final spot, reducing capacity to current size or completing a project cancels remaining pending requests. Reopening allows new requests. Deleting a project deletes its requests in the same transaction.

## Account and session APIs

Use JSON request bodies and send the session cookies. All routes below include the API prefix.

- `PATCH /api/auth/password` takes `currentPassword` and `newPassword`. A successful change signs out every device.
- `POST /api/auth/forgot-password` takes `email`. Configure `SMTP_URL` and `MAIL_FROM` in the server environment. Missing settings return 503. With mail configured the route returns 202 whether or not the email exists. Delivery runs in the server process. A 202 response does not confirm delivery.
- `POST /api/auth/reset-password` takes the emailed code as `token` and a `newPassword`. Codes expire after 15 minutes and work once. Request a fresh code after one minute. Successful resets sign out all devices.
- `GET /api/sessions` lists your devices. Use `DELETE /api/sessions/SES_…` with the returned publicId, `DELETE /api/sessions/current` for this device or `DELETE /api/sessions` for all devices.
- `DELETE /api/users/me` requires the current password. The transaction removes the account, owned projects and groups, both sides of direct chats, their histories and attachments, requests, connections, memberships, related alerts and the user’s messages elsewhere. Other owners keep their projects. External avatar removal runs after commit and may need retry.

Password change, recovery and account deletion share a limit of 15 requests per IP per 15 minutes per server process. Use a shared limiter for multiple instances.

## Project lists and openings

`GET /api/users/me/projects?role=joined&status=OPEN&page=1&limit=10` returns projects and pagination. The role can be `all` (default), `owned` or `joined`. Omit status to include all states. The limit ranges from 1 to 50. `GET /api/projects/:publicId/members` returns the owner separately from the members.

Example body for `POST /api/projects` with one reserved spot and one general spot in addition to the owner. Replace the sample skill ID with an ID from skill search.

```json
{
  "title": "Mobile issue tracker",
  "maxMembers": 3,
  "openings": [
    {
      "title": "Android developer",
      "skills": [
        { "skill": "SKL_abcdefghijkl", "level": "INTERMEDIATE", "weight": 3 }
      ]
    }
  ]
}
```

Each opening reserves one spot. Skill levels are BEGINNER, INTERMEDIATE or ADVANCED. Weight is an integer from 1 to 5 and defaults to 1. Project search scores available openings against the viewer's skills. See [compatibility scoring](../docs/02_API_SPECIFICATION.md#compatibility-scores). Applicant lists retain their existing order.

Use `PATCH /api/projects/:publicId` with the full openings array to edit it. Keep the returned opening publicId for existing positions and omit it for new ones. Filled positions cannot be removed until the member leaves or is removed.

Send `projectPublicId` and `openingId` to `POST /api/collaboration-requests/apply` or `POST /api/collaboration-requests/invite`. Invitations also require a username. Omit openingId for a general spot. Each candidate can have one pending request per project. Filling or removing an opening cancels other pending requests for that spot.


## Matching performance

Personalized search scans filtered candidates in batches of 100. It retains up to page times limit results in score buckets and counts all candidates. Ranked requests with page times limit over 1,000 return 400. Broad searches still cost more. Ordinary browsing uses database pagination. Benchmark realistic data volumes before scaling.

## Real-time project chat

Start the API with the replica set as described above. The HTTP listener also accepts Socket.IO 4 WebSocket connections. For a separate web origin set CLIENT_ORIGIN to its exact origin, for example http://localhost:5173. Use a same-origin development proxy for HTTP routes if the browser and API run on different ports. Proxy WebSocket upgrades at /socket.io/ when using a reverse proxy.

See [workspace routes and events](../docs/02_API_SPECIFICATION.md#workspaces-and-project-conversations). The server accepts 60 HTTP sends per user per minute and 90 socket events per connection per minute. Files are stored in MongoDB. Production uploads require a clean scan through the local ClamAV socket. Missing or failed scans return 503. Local development skips scanning when CLAMAV_SOCKET is unset. Chat history remains after a sender deletes their account. Project deletion removes that project's history.

Live delivery currently uses one Node process. Multiple API instances would need a shared event adapter and shared rate limits. Clients must recover missed events using history. The test suite uses real local Socket.IO clients and a temporary MongoDB replica set.

## In-app notifications

The existing authenticated Socket.IO connection receives inbox events independently of workspace subscriptions. No email or push provider is involved. Start the server with a transaction-capable database. See [notification endpoints and events](../docs/02_API_SPECIFICATION.md#notifications).

Notifications persist in MongoDB. Live events are best effort within the current Node process. On reconnect, reload the inbox and unread count. Multiple backend processes would need a shared event transport.

## Conversations and skills

Direct chats require an accepted connection to send. Named groups start with 2–49 accepted contacts. Project conversations follow membership. See the [API specification](../docs/02_API_SPECIFICATION.md#workspaces-and-project-conversations). Startup adds missing catalog entries. GET /api/skills lists allowed choices. Use their public IDs in forms.

## Phase 2 GitHub integration

See the [GitHub setup and verification guide](../docs/GITHUB.md) for local simulation, real OAuth, webhooks and contribution limits.
