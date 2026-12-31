# DevConnect API Specification

> Version: 1.0
>
> Status: Draft
>
> Last Updated: December 2026

---

# 1. Overview

The DevConnect backend exposes a REST API for user authentication, developer networking, profile management, skill management, project management, collaboration requests, and project member management. Project group chat, session management and recommendations are available. In-app notifications are available. Reviews are planned.

---

# 2. API Conventions

> **Identifier Convention:** All route parameters named `:publicId` refer to nanoid-generated public identifiers. MongoDB ObjectIds are never exposed through the public API.

| Item           | Standard         |
| -------------- | ---------------- |
| Protocol       | HTTPS            |
| Format         | JSON             |
| Authentication | JWT Access Token |
| Base URL       | `/api/`          |
| Time Format    | ISO 8601         |

| CRUD Operation     | HTTP Method |
| ------------------ | ----------- |
| Create             | POST        |
| Read               | GET         |
| Partial Update     | PATCH       |
| Replace (Reserved) | PUT         |
| Delete             | DELETE      |

### Authentication Requirements

| Access Type | Authentication Method    |
| ----------- | ------------------------ |
| Public      | None                     |
| Protected   | JWT Access Token         |
| Refresh     | HTTP-only Refresh Cookie |

### Authentication

All paths below use the `/api` prefix. See [backend setup and examples](../server/BACKEND.md) for email configuration, session changes, and role openings.

| Token         | Storage                                | Purpose                                                      |
| ------------- | -------------------------------------- | ------------------------------------------------------------ |
| Access Token  | HTTP-only cookie `token` | Authenticate protected API requests                          |
| Refresh Token | HTTP-only cookie `jwt`                 | Obtain new access tokens and manage multiple active sessions |

**Token Lifetime**

- Access Token: 15 minutes
- Refresh Token: 30 days

**Cookie Configuration**

- HttpOnly
- Secure (production)
- SameSite=Strict

### Request limits and pagination

Send cookies with browser requests from the configured origin. Production requires HTTPS and a same-site frontend. The API accepts JSON up to 64 KiB. A 429 response includes Retry-After. See [the backend audit](../server/PRODUCTION_AUDIT.md) for limits, readiness and production settings.

Connection, application and invitation lists return newest items first. Pass `page` (1–1000) and `limit` (1–50), defaulting to page 1 with 20 rows. Read `data.pagination.hasMore` before requesting the next page. Personalized rankings require page times limit at most 1,000.

### Standard Response

```json
{
	"success": true,
	"message": "Operation completed successfully.",
	"data": {}
}
```

### Paginated Response

```json
{
	"success": true,
	"data": [],
	"pagination": {
		"page": 1,
		"limit": 10,
		"total": 100
	}
}
```

### Error Response

```json
{
	"success": false,
	"message": "Descriptive error message"
}
```

---

# 3. API Modules

| Module         | Purpose                                                |
| -------------- | ------------------------------------------------------ |
| Authentication | Register, login, logout, refresh token                 |
| Users          | Profile, skills, account management                    |
| Connections    | Developer connection requests and professional network |
| Skills         | Autocomplete search and skill creation                 |
| Projects       | Create, update, search and manage projects             |
| Recommendations | Personalized projects and developers |
| Collaboration  | Collaboration requests between developers and projects |
| Conversations  | Create and fetch conversations                         |
| Messages       | Send and receive messages                              |
| Reviews        | Submit and view reviews                                |
| Notifications  | User notifications                                     |
| Sessions       | Manage active login sessions                           |

---

# 4. Endpoints

## Authentication

| Method | Endpoint         | Auth | Description          | Notes                      |
| ------ | ---------------- | ---- | -------------------- | -------------------------- |
| POST   | `/auth/register` | No   | Register a new user  | Public endpoint            |
| POST   | `/auth/login`    | No   | Log in               | Public endpoint            |
| POST   | `/auth/logout`   | Yes  | Log out              | Current authenticated user |
| POST   | `/auth/refresh`  | No   | Refresh access token | Uses refresh token         |
| GET    | `/auth/me`       | Yes  | Get current user     | Current authenticated user |
| PATCH | `/auth/password` | Yes | Change password | Send currentPassword and newPassword |
| POST | `/auth/forgot-password` | No | Request a code by email | Send email |
| POST | `/auth/reset-password` | No | Reset password | Send token and newPassword |
| POST | `/auth/logout-all` | Yes | Sign out everywhere | Same as DELETE /sessions |
| POST | `/auth/refreshToken` | No | Refresh both cookies | Alias for /auth/refresh |

## Users

| Method | Endpoint             | Auth | Description                 | Notes                                  |
| ------ | -------------------- | ---- | --------------------------- | -------------------------------------- |
| GET | `/users/me` | Yes | Current profile | Same as /auth/me |
| DELETE | `/users/me` | Yes | Delete current account | Password required. Also removes owned projects, groups, direct chats, their histories and the user’s messages elsewhere |
| GET    | `/users/:publicId`   | No   | Get user profile            | Public endpoint                        |
| PATCH  | `/users/me`          | Yes  | Update profile              | Owner only                             |
| GET    | `/users/me/projects` | Yes  | Get current user's projects | role=owned, joined or all. Optional status, page and limit                     |
| POST   | `/users/search`      | No   | Search developers           | Structured filters, paginated response |

## Skills

| Method | Endpoint         | Auth | Description                     | Notes                                         |
| ------ | ---------------- | ---- | ------------------------------- | --------------------------------------------- |
| GET | `/skills` | No | List selectable catalog entries | Returns names and public IDs |
| GET    | `/skills/search` | No   | Search skills                   | Autocomplete                                  |
| POST   | `/skills`        | Yes  | Create or return existing skill | Catalog names only. Unknown names return 400 |

## Connections

| Method | Endpoint                        | Auth | Description               | Notes                 |
| ------ | ------------------------------- | ---- | ------------------------- | --------------------- |
| GET | `/connections/status/:publicId` | Yes | Read relationship with this user | Returns connection or null |
| POST   | `/connections/request/:publicId` | Yes  | Send connection request   | Authenticated user    |
| GET    | `/connections/incoming`         | Yes  | List incoming requests    | Authenticated user    |
| GET    | `/connections/outgoing`         | Yes  | List outgoing requests    | Authenticated user    |
| GET    | `/connections`                  | Yes  | List accepted connections | Authenticated user    |
| PATCH  | `/connections/:publicId/accept` | Yes  | Accept connection request | Recipient only        |
| PATCH  | `/connections/:publicId/reject` | Yes  | Reject connection request | Recipient only        |
| PATCH  | `/connections/:publicId/cancel` | Yes  | Cancel sent request       | Sender only           |
| DELETE | `/connections/:publicId`        | Yes  | Remove connection         | Either connected user |

## Projects

| Method | Endpoint                                | Auth | Description                | Notes                                  |
| ------ | --------------------------------------- | ---- | -------------------------- | -------------------------------------- |
| POST   | `/projects`                             | Yes  | Create project             | Authenticated user                     |
| POST   | `/projects/search`                      | No   | Search projects            | Structured filters, paginated response |
| GET    | `/projects/:publicId`                   | No   | Get project                | Public, private for team or unlisted for owner                        |
| PATCH  | `/projects/:publicId`                   | Yes  | Update project             | Owner only                             |
| DELETE | `/projects/:publicId`                   | Yes  | Delete project             | Owner only                             |
| PATCH  | `/projects/:publicId/status`            | Yes  | Mark project as completed  | Owner only; requires IN_PROGRESS       |
| DELETE | `/projects/:publicId/members/me`        | Yes  | Leave project              | Project member only                    |
| DELETE | `/projects/:publicId/members/:username` | Yes  | Remove member from project | Owner only                             |
| GET    | `/projects/:publicId/members`           | No   | List project members       | Same visibility as project details                        |

## Personalized recommendations

Use the signed-in viewer's cookies. Requests take query parameters only. All three routes require authentication (401 otherwise) and reject unknown parameters (400). The server sets `Cache-Control: private, no-store`.

| GET endpoint | Response under data |
| --- | --- |
| `/api/recommendations?limit=3` | First page of each section under `projects`, `developers.collaboration`, `developers.mentorship` and `developers.exchange` |
| `/api/recommendations/projects?page=1&limit=10` | One project section |
| `/api/recommendations/developers?mode=exchange&page=1&limit=10` | One developer section. Modes are `collaboration` (default), `mentorship` and `exchange` |

The overview limit applies to each section and ranges from 1 to 10 (default 3). Dedicated lists accept page 1–1000 and limit 1–50 (default 10). Each section contains the following fields.

- `items` contains public search results with a positive `match.score` and the same [skill evidence as search](#compatibility-scores). Developers may qualify in more than one section.
- `matching` contains mode, personalized and reason. When skills or relevant learning goals are missing, the affected section returns an empty list with `ADD_SKILLS` or `ADD_LEARNING_GOALS`. Ordinary search remains available. An eligible user with no matches receives an empty list with personalized true and reason null.
- `pagination` contains page, limit, total and totalPages after exclusions and scoring.

Project suggestions require an open public project with an available matching spot. They exclude the viewer's own projects, joined projects and projects with pending applications or invitations involving the viewer. Developer suggestions exclude the viewer and both directions of pending, accepted and rejected connections. Cancelled requests no longer suppress recommendations. All lists refresh when requested.

## Collaboration

| Method | Endpoint                                        | Auth | Description                     | Notes                                         |
| ------ | ----------------------------------------------- | ---- | ------------------------------- | --------------------------------------------- |
| POST   | `/collaboration-requests/apply`                 | Yes  | Apply to join a project         | Authenticated developer                       |
| POST   | `/collaboration-requests/invite`                | Yes  | Invite a developer to a project | Project owner only                            |
| GET    | `/collaboration-requests/applications/outgoing` | Yes  | List my outgoing applications   | Authenticated developer                       |
| GET    | `/collaboration-requests/applications/incoming` | Yes  | List incoming applications      | Project owner only                            |
| GET    | `/collaboration-requests/invitations/incoming`  | Yes  | List incoming invitations       | Authenticated developer                       |
| GET    | `/collaboration-requests/invitations/outgoing`  | Yes  | List outgoing invitations       | Project owner only                            |
| PATCH  | `/collaboration-requests/:publicId/accept`      | Yes  | Accept a collaboration request  | Request receiver only                         |
| PATCH  | `/collaboration-requests/:publicId/reject`      | Yes  | Reject a collaboration request  | Request receiver only                         |
| PATCH  | `/collaboration-requests/:publicId/cancel`      | Yes  | Cancel a pending request        | Applicant (application) or owner (invitation) |

## Workspaces and project conversations

Every project has one group conversation. Its public ID is the project ID. Only the owner and current members can access it, including for public projects. Members see the full history when they join. Leaving or removal revokes access. Completed projects retain read-only history. Project deletion removes the messages and attachment bytes.

Paths below include the API prefix. All require session cookies.

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/api/conversations?page=1&limit=10` | List my direct, group and project conversations by latest activity, including unread counts |
| POST | `/api/conversations` | Pass projectPublicId, or kind and participants to start a chat |
| GET | `/api/conversations/:publicId` | Open a project or chat by public ID |
| GET | `/api/projects/:publicId/workspace` | Return the project, team, role, canSend, readThrough, lastSequence and unreadCount |
| GET | `/api/conversations/:publicId/messages` | Return messages in sequence order and hasMore |
| POST | `/api/conversations/:publicId/messages` | Send a message. Returns 201 on creation or 200 on retry |
| PATCH | `/api/conversations/:publicId/read` | Send a JSON body such as `{"through":12}` to advance the current user's read position |
| GET | `/api/conversations/:publicId/messages/:messageId/attachment` | Download an attachment after checking membership |

The prefixes `/api/projects/:publicId/workspace` and `/api/conversations/:publicId` support the same operations. Message history defaults to the latest 30 entries. Use limit 1–50 with either `before=23` for older messages or `after=23` for catch-up. Both cursors exclude sequence 23. Unread counts exclude the viewer's own messages.

For a direct conversation send `{"kind":"direct","participants":["USR_…"]}`. The same pair reuses its history. Removing the connection blocks future sends. For a group send `{"kind":"group","title":"Design review","participants":["USR_…","USR_…"]}` with 2–49 distinct accepted contacts. Use the resulting CHT_ identifier for messages, read cursors and the projectPublicId field in workspace socket events. CHAT_MESSAGE and GROUP_ADDED notifications include conversationPublicId.

### Sending a message

```json
{
  "content": "The new build is ready to test.",
  "links": ["https://example.com/build"],
  "clientMessageId": "build_42"
}
```

Send text up to 4,000 characters, up to five HTTP or HTTPS links, or a file. At least one is required. Use a fresh clientMessageId per message (1–80 letters, digits, hyphens or underscores). Retry with the same ID to recover the saved message without broadcasting it again. IDs are scoped to the project and sender.

For one PNG, JPEG, PDF or TXT attachment up to 2 MiB, use multipart/form-data with the file field `attachment` and optional `content`, `clientMessageId` and `links[]` fields. Use simple filenames. The API returns metadata in the message. Fetch bytes separately. Production rejects unsafe attachments with 400 and unavailable scans with 503. Render user text as plain text.

### Socket.IO events

Use Socket.IO 4 with WebSocket transport on the API server. Connect with the access cookie. Subscribe to message:new before joining. Every client event includes projectPublicId. Acknowledgements return success and data, or success false with status and message.

| Direction | Event | Details |
| --- | --- | --- |
| Client to server | `workspace:join` | Subscribe and receive lastSequence |
| Client to server | `workspace:leave` | Unsubscribe without giving up project membership |
| Client to server | `message:send` | Include the JSON message fields above. Use HTTP for files |
| Client to server | `message:read` | Include through and receive the updated conversation summary |
| Server to client | `message:new` | Saved message for a subscribed project, including sequence and projectPublicId |
| Server to client | `workspace:revoked` | Stop displaying the workspace and clear local data for projectPublicId |

Order messages by sequence and deduplicate by message publicId. After connecting or seeing a gap, join and fetch history after the last contiguous sequence until hasMore is false. Merge any events received during catch-up. On access expiry, refresh the session over HTTP, reconnect and rejoin. The server checks membership and active sessions before fan-out.

## Reviews

| Method | Endpoint                   | Auth | Description      | Notes              |
| ------ | -------------------------- | ---- | ---------------- | ------------------ |
| POST   | `/reviews`                 | Yes  | Create review    | Collaborators only |
| GET    | `/users/:publicId/reviews` | No   | Get user reviews | Public endpoint    |

## Notifications

The inbox belongs to the signed-in user. All paths here include the API prefix. Responses use private, no-store caching.

| Method | Endpoint | Response under data |
| --- | --- | --- |
| GET | `/api/notifications?page=1&limit=20` | notifications, pagination and unreadCount |
| GET | `/api/notifications/unread-count` | unreadCount |
| PATCH | `/api/notifications/:publicId/read` | publicId, isRead, readAt and unreadCount |
| PATCH | `/api/notifications/read-all` | modifiedCount and unreadCount |

Results are newest first. The default limit is 20 and the maximum is 50. Use `unread=true` and an optional `type` filter, for example `GET /api/notifications?unread=true&type=MESSAGE`. The unread count covers the whole inbox. Both PATCH routes take no body and are safe to repeat. A missing notification or one belonging to another user returns 404.

| Event types | Recipients |
| --- | --- |
| CONNECTION_REQUEST, CONNECTION_ACCEPTED, CONNECTION_REJECTED | Recipient of the request or original sender of a resolved request |
| APPLICATION_RECEIVED, APPLICATION_ACCEPTED, APPLICATION_REJECTED | Project owner or applicant |
| INVITATION_RECEIVED, INVITATION_ACCEPTED, INVITATION_REJECTED | Invited developer or owner |
| MEMBER_JOINED, MEMBER_LEFT | Existing teammates. On joining, the owner already made the decision or received the invitation result |
| MEMBER_REMOVED | Removed developer |
| PROJECT_COMPLETED | Project members |
| MESSAGE | Other current teammates, including users outside the chat room |

Each item has a publicId, type, title, message, actor summary, optional project summary, createdAt, isRead and readAt. Relevant references include connectionPublicId, requestPublicId, messagePublicId and sequence. Notifications omit chat content, file data and private account details.

### Real-time inbox

An authenticated Socket.IO connection automatically receives personal events. No separate subscription is needed. Listen before loading the inbox.

- `notification:new` carries `{ notification, unreadCount }`. Merge by notification publicId.
- `notifications:updated` carries `{ unreadCount }`. Refresh any visible inbox list to reconcile reads and removed alerts across devices. Fetch the inbox on reconnect to recover missed events.

Responding to a request marks its alert read. Cancelling it removes the stale alert. Reading a conversation clears message alerts through the same sequence. Reading the notification inbox alone does not advance chat history. Leaving or removal clears prior alerts for that project. Project deletion removes its alerts.

## Sessions

| Method | Endpoint              | Auth | Description             | Notes                      |
| ------ | --------------------- | ---- | ----------------------- | -------------------------- |
| GET    | `/sessions`           | Yes  | List active sessions    | Current authenticated user |
| DELETE | `/sessions/:publicId` | Yes  | Remove a device session | Current authenticated user |
| DELETE | `/sessions/current`   | Yes  | Logout current device   | Current authenticated user |
| DELETE | `/sessions`           | Yes  | Logout all devices      | Current authenticated user |

---

# 5. Authorization

| Resource/Action           | Access                 |
| ------------------------- | ---------------------- |
| Public Profiles           | Public                 |
| User Profile Update       | Owner                  |
| Send Connection Request   | Authenticated User     |
| Manage Connection Request | Request Participants   |
| Remove Connection         | Connected Users        |
| Project Update            | Owner                  |
| Project Delete            | Owner                  |
| Complete Project          | Owner                  |
| Leave Project             | Project Member         |
| Remove Project Member     | Owner                  |
| Project Members           | Owner / Project Member |
| Collaboration Request     | Authenticated User     |
| Sessions                  | Authenticated User     |
| Accept / Reject Request   | Request Receiver       |
| Cancel Application        | Applicant              |
| Cancel Invitation         | Project Owner          |
| Messaging                 | Project Members        |
| Reviews                   | Collaborators          |

---

# 6. Search Request Bodies

Developer and project search endpoints use POST requests with structured JSON request bodies instead of query parameters.

- **Pagination:** Use `page` (page number) and `limit` (results per page) fields.
- **Sort:** Use the `sort` field (e.g., `"best_match"`).
- **Text Search:** Optionally include a `q` field for free-text queries.
- **Filters:** Use structured filter objects—do not use comma-separated query parameters.

## Compatibility scores

Send the signed-in user's cookies to `POST /api/projects/search` or `POST /api/users/search`. Both default to `sort: "best_match"`. Existing filters narrow the results before scoring. Best match ranks the entire filtered set before pagination. Date and username sorts keep the requested order and calculate compatibility only for the returned page. Equal scores sort by project title or username, then database ID. Developer search excludes the signed-in user.

`data.matching` reports `mode`, `personalized` and `reason`. When personalization is off, ordinary search remains available and results omit `match`. Reasons are `SIGN_IN_REQUIRED`, `ADD_SKILLS` or `ADD_LEARNING_GOALS`. At least one skill with a level is required. Mentorship and exchange also require a learning goal above the viewer's current level.

Personalized results include `match.score` from 0 to 100. A score of zero means no fit under that rule. An item with `match: null` has no applicable score and sorts after numeric results in Best match. The percentages measure skill coverage, not predicted success.

### Projects

`match.bestOpeningId` identifies the best available role. A null ID in a scored match identifies a general spot. `match.choices` lists available options in score order, including title, opening ID, score and per-skill evidence. Closed, owned or already joined projects stay browsable without a score. Filled roles and options without requirements are skipped.

Beginner, intermediate and advanced count as 1, 2 and 3. A missing skill contributes zero. Each skill contributes the viewer's level divided by the required level, capped at 1. The final percentage is the weighted mean, rounded once. General requirements default to beginner with weight 1. An opening overrides a repeated general skill. For example, intermediate against advanced with weight 3 plus a missing skill with weight 1 scores 50%.

### Developers

Pass one of these values in `mode`. Each result explains `shared` (coverage of the viewer's skills), `learn` (what the other person can teach the viewer) and `teach` (the reverse). Learning credit measures how much of the gap between the learner's starting and target levels the teacher can cover. A teacher at the learner's current level earns zero. Duplicate profile skills use the highest level. A direction with no goals has a null score.

- `collaboration` is the default. It averages shared and learn scores equally, or uses shared alone when there are no learning goals.
- `mentorship` uses learn alone.
- `exchange` requires positive scores in both directions. Otherwise it scores zero. It uses the harmonic mean so a weak direction lowers the score. For example, 50% and 100% yield 67%.

Skill evidence contains publicId, name, startingLevel, target, actual, weight and score. A null actual level indicates a missing skill.

**Example: Developer search request body**

```json
{
	"q": "shiv",
	"mode": "mentorship",
	"skills": [
		{
			"skill": "SKL_abcdefghijkl",
			"level": "ADVANCED"
		}
	],
	"developerType": "STUDENT",
	"sort": "best_match",
	"page": 1,
	"limit": 10
}
```

**Example: Project search request body**

```json
{
	"q": "chat",
	"requiredSkills": [
		{
			"skill": "SKL_abcdefghijkl"
		}
	],
	"status": "OPEN",
	"sort": "best_match",
	"page": 1,
	"limit": 10
}
```

---

# 7. Authentication Flow

```text
Client
   │
   ▼
Login
   │
   ▼
Access Token + Refresh Cookie
   │
   ▼
Authenticated Requests
   │
   ▼
Access Token Expires
   │
   ▼
POST /auth/refresh (refresh cookie sent automatically)
   │
   ▼
New Access Token
```

---

# 8. HTTP Status Codes

| Code | Meaning               |
| ---- | --------------------- |
| 200  | Success               |
| 201  | Resource created      |
| 204  | No Content            |
| 400  | Invalid request       |
| 401  | Unauthorized          |
| 403  | Forbidden             |
| 404  | Resource not found    |
| 409  | Conflict              |
| 422  | Validation failed     |
| 500  | Internal server error |

### Standard Error Types

- VALIDATION_ERROR
- UNAUTHORIZED
- FORBIDDEN
- NOT_FOUND
- CONFLICT
- INTERNAL_SERVER_ERROR

---

# 9. Versioning

- **Base URL:** `/api/`
- Breaking API changes will be introduced through versioned endpoints (e.g., `/api/v2`).

---

# 10. API Naming Conventions

- Use lowercase letters and hyphens to separate words in endpoint paths (e.g., `/user-profiles`).
- Use plural nouns for resource names (e.g., `/users`, `/projects`).
- Use HTTP methods to represent actions (e.g., `GET` for retrieval, `POST` for creation).
- Use nested routes to represent resource relationships (e.g., `/projects/:publicId/members`).

---

# 11. API Design Principles

- RESTful endpoints
- JSON request/response
- Consistent error format
- JWT authentication
- HTTP status codes
- Resource-based URLs
- Complex search endpoints use POST with structured request bodies (not query params).
- Public IDs are accepted by clients and resolved internally to MongoDB ObjectIds.

## Phase 1 workspaces

| Method | Path | Access and response |
| --- | --- | --- |
| GET | /api/work | Signed-in user's projects, assigned tasks, milestones and completion counts |
| GET | /api/work/portfolio/:userId | Public project summaries and dates of joining, creating and completing assigned work. Excludes private and unlisted projects and task text |
| GET | /api/work/:projectId | Current team only. Returns revision, people, tasks, milestones, owner flag and status |
| POST | /api/work/:projectId/:kind | Create a task or milestone |
| PATCH | /api/work/:projectId/:kind/:key | Replace the editable fields of an existing item |
| DELETE | /api/work/:projectId/:kind/:key | Owner only. Deleting a milestone unlinks its tasks |

Use public IDs for projects and users. Kind is `tasks` or `milestones`. All writes require the current numeric revision. For POST and PATCH also send value. A task request looks like this.

```json
{"revision":0,"value":{"title":"Review onboarding","description":"","priority":"Medium","status":"todo","due":"2027-01-08","assignee":"","milestone":""}}
```

Milestones take title and due. Use an empty string to clear a due date, assignee or milestone. Task statuses are todo, doing and done. Priorities are Low, Medium and High. Team members can create and update tasks. Owners manage milestones and deletions. Completed projects are read-only. On HTTP 409, reload and review the latest version before retrying. The Socket.IO event `work:changed` carries no task content. Clients fetch current data through authenticated routes.
