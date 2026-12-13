# Continuum Cloud: plan

Status: proposed, 6 December 2026. Decided with the owner: **hybrid**. Continuum stays local-first by default and gains an opt-in hosted console at `app.continuumgroup.dev`, which you sign into with GitHub. Scope: everything Supermemory's console offers that fits a coding-memory product (console and sign-in, connectors, memory graph, spaces and profiles, chat with memory, hosted MCP), built on Continuum's own ground: evidence about code.

See also: [`ROADMAP.md`](./ROADMAP.md), [`ARCHITECTURE.md`](./ARCHITECTURE.md).

---

## 1. What we are matching

| Supermemory has | Continuum Cloud equivalent | What Continuum adds that Supermemory lacks |
|---|---|---|
| Console (console.supermemory.ai): Data / Developer tools / Settings | Console at `app.continuumgroup.dev`, the same dashboard pages as local, served from synced data | Evidence labels on every record, checks that go out of date, task replay |
| Sign in, API keys, usage | Sign in with GitHub; API keys and device tokens per space; usage page | `continuum login` from the terminal (device flow), works on Windows |
| Connectors (GitHub, Notion, Drive, Gmail, S3, …) with webhooks | GitHub first (GitHub App, webhooks), then Linear, Slack, Notion, Google Drive | PR rationale **anchored to the code it changed**, so it goes stale when that code changes |
| Memory graph: facts that update and link over time | Memory graph v2: zoom, filters, time scrubber, `supersedes` / `relates-to` links between records | Links to files, symbols, checks and tasks, not only to other memories |
| Spaces (container tags), scoped keys | Spaces = a team's set of repositories; keys scoped to spaces | Repository is a natural space; nothing to tag by hand |
| Profiles: static + dynamic | Personal profile (shipped) + a dynamic project profile per repository | Built from records with evidence, not just text |
| Nova: chat with your memories | Ask: chat over a space's memory, citing each record with its label | Answers say which claims are verified and which are agent-reported |
| Hosted MCP (OAuth or API key), one-line installs | Hosted MCP at `app.continuumgroup.dev/mcp`, OAuth 2.1 or API key; `setup <agent> --cloud` | Same seven tools as local, so agents need nothing new |

Not copied: Supermemory's name, look, or copy. The console keeps Continuum's identity (warm paper, iris, Geist, the thread).

## 2. Principles, updated

1. **Local-first stays the default.** Nothing leaves the machine until you run `continuum sync on` for a repository. The privacy page says exactly what syncs.
2. **Redact before upload.** Events pass through the same redaction and `.continuumignore` as capture, on the client, before they are sent. The server redacts again on the way in.
3. **Honest evidence, everywhere.** Imported records get a new label, *imported* (from GitHub, Linear, …), and are never shown as verified.
4. **Forget means forget.** `forget`, `compact` and `sync off --delete` change the cloud copy within one sync; deleting the account deletes everything within 24 hours.
5. **Never disturb the agent.** Sync runs in the background (watcher or daemon), never inside a hook's time budget.
6. **Local AI rule unchanged.** The local product calls no AI APIs. Only the cloud's Ask feature and optional summaries use a model, through Vercel AI Gateway, and only for spaces that turned it on.

## 3. Architecture

```
 your machine                                   app.continuumgroup.dev (Vercel)
┌──────────────────────────────┐   HTTPS   ┌──────────────────────────────────────────┐
│ agents ─hooks/MCP─▶ store    │  push ──▶ │ /api/sync   validate → events (Postgres)  │
│ (unchanged)          │       │  ◀── pull │             project → snapshots           │
│ continuum sync ◀─────┘       │           │ /api/auth   Better Auth + GitHub          │
│  (redact, batch, cursor)     │           │ /api/github GitHub App webhooks → importer│
└──────────────────────────────┘           │ /api/ask    AI SDK + AI Gateway, tools    │
                                           │ /mcp        Streamable HTTP, OAuth/API key│
   agents anywhere ── MCP ───────────────▶ │ console     apps/web in cloud mode        │
                                           └──────────────────────────────────────────┘
```

**Key reuse:**
- **Wire format = the existing export format.** `HistoryExport` (`packages/store/src/exportFormat.ts`) already validates events; sync sends batches of the same shape.
- **One projection.** The server runs `project()` from `packages/store/src/projector.ts` over a `GraphIndex`, so the cloud's graph is the local graph. Phase 0 spike: run the projector without `node:sqlite`.
- **One dashboard.** `apps/web` already switches data source in `services/dataMode.ts`; the console adds `cloudContinuumService.ts` behind the same interface. Every page (Overview, Memory, Activity, Replay, Briefings) works in the cloud on day one.

**Stack:**
- `apps/cloud`: Hono on Vercel Functions (Node, Fluid Compute).
- Neon Postgres through the Vercel Marketplace, with Drizzle migrations.
- Better Auth with GitHub sign-in and its MCP/OAuth provider plugin.
- A GitHub App for repository access and webhooks.
- AI SDK through AI Gateway for Ask.

**Data model (Postgres):**
`users`, `accounts`, `sessions` (Better Auth) · `spaces`, `space_members(role)` · `repositories(space_id, github_id, full_name, sync_enabled)` · `devices(user_id, name, token_hash, last_seen)` · `api_keys(space_id, scopes, key_hash)` · `events(repo_id, seq, client_id, client_seq, type, payload jsonb, evidence, source, occurred_at)`, unique on `(repo_id, client_id, client_seq)` for idempotency · `snapshots(repo_id, upto_seq, graph jsonb)` · `connectors(space_id, kind, config, status)` · `connector_items(connector_id, external_id, event_seq)` · `ask_threads`, `ask_messages` · `usage(space_id, day, events, asks, tokens)`.

Every query is scoped by `space_id` through one data-access layer (repository pattern). A test fails if any route reads a table without the scope.

## 4. Phases and pull requests

Each item is one PR against `main`, tests first. Sizes: S ≤ 1 day, M 2–3 days, L ≈ 1 week.

### Phase 0: Foundations (≈ 1 week)

| # | PR | Done when | Size |
|---|---|---|---|
| C0.1 | **Projection without SQLite.** Extract `project()` + `GraphIndex` behind a `Mutations` interface that an in-memory store implements; add `@continuum/store/projection` entry. | A test replays a fixture history in memory and gets the same graph as `ContextStore`. | M |
| C0.2 | **`@continuum/sync` protocol package.** Batch schema (zod), cursor, idempotency keys, size limits, version header; validators shared by client and server. | Round-trip and rejection tests (oversize, unknown type, bad evidence, unredacted secret). | M |
| C0.3 | **`apps/cloud` skeleton.** Hono app, health route, Drizzle schema + migrations, envelope `{ ok, data, error }`, request logging, rate limiting. Preview deploy on Vercel. | `GET /api/health` green on a preview URL; migrations run in CI against a Neon branch. | M |
| C0.4 | **Tenancy guard.** Data-access layer that requires a `SpaceScope`; lint/test that bans raw table access in routes. | Cross-space read test fails closed. | S |

**You do:** create the Vercel project for `apps/cloud`, add Neon from the Marketplace, register a GitHub App (we write the manifest), and point `app.continuumgroup.dev` at it.

### Phase 1: Console with GitHub sign-in and one-way sync, the MVP (≈ 2–3 weeks)

| # | PR | Done when | Size |
|---|---|---|---|
| C1.1 | **Sign in with GitHub.** Better Auth, sessions, CSRF, sign-out; first sign-in creates a personal space. | Playwright signs in against a GitHub OAuth mock. | M |
| C1.2 | **`continuum login` / `logout`.** OAuth device flow; device token stored in the per-user folder (0600; DPAPI-equivalent note for Windows). | Works on Windows, macOS, Linux in CI with a mocked server. | M |
| C1.3 | **`continuum sync on|off|status`.** Per-repository opt-in; background push from the watcher/daemon; cursor, retry with backoff, offline queue; redaction + `.continuumignore` enforced client-side. | Kill-network test resumes without loss or duplicates; `doctor` reports sync health. | L |
| C1.4 | **Ingest and project.** `/api/sync/push` validates, stores, projects into `snapshots`; re-redacts server-side. | Server graph equals local graph for the eval fixtures. | M |
| C1.5 | **Forget and compact in the cloud.** A rewrite uploads the rewritten history, which replaces the cloud copy atomically; `sync off --delete`. | `forget` test: the record is gone from cloud API responses after one sync. | M |
| C1.6 | **Console shell.** `apps/web` cloud mode: sidebar Data (Overview, Repositories, Memory, Activity) / Developer (Devices, API keys, MCP, Usage) / Settings (Profile, Team, Privacy); `cloudContinuumService`. | Every existing dashboard page renders from cloud data; axe passes in both themes. | L |
| C1.7 | **Repository picker.** Lists repos the GitHub App can see; shows which are syncing and the command to start. | A synced repo appears within 10 s of first push. | M |
| C1.8 | **Privacy and docs.** Privacy page, docs "Continuum Cloud", README section; what syncs, what never does. | Reviewed by you before merge. | S |

### Phase 2: GitHub connector and two-way sync (≈ 2 weeks)

| # | PR | Done when | Size |
|---|---|---|---|
| C2.1 | **`imported` evidence label** in `@continuum/core`, briefings, dashboard, eval. | Eval scenario: an imported record is never shown as verified. | S |
| C2.2 | **GitHub importer.** Webhooks (`pull_request`, `pull_request_review`, `issues`, `issue_comment`), signature-verified, idempotent. Merged PR → note anchored to the files it changed; closed unmerged PR → previous attempt; issue labelled bug → known issue; review "changes requested" → note on the PR's files. Backfill the last 90 days on connect. | Webhook replay fixtures produce the expected records; a change to an anchored file marks them stale. | L |
| C2.3 | **Pull.** `/api/sync/pull` sends records created in the cloud (imports, Ask-saved notes, hosted-MCP decisions, teammates' shared records) to local stores. | Local briefing shows a merged PR's rationale after `sync`. | M |
| C2.4 | **Local GitHub connector** (no cloud): `continuum connect github` imports through `gh`/a token on demand. | Works with sync off. | M |
| C2.5 | **Connectors page.** Status, last sync, item counts, disconnect with "keep or delete imported records". | E2E: disconnect + delete removes the records. | M |
| C2.6 | **PR comments (roadmap #18), cloud flavour.** The GitHub App comments on a PR that changes anchored code, listing the decisions it touches. | Comment appears on a fixture PR. | M |

### Phase 3: Memory graph v2, spaces, profiles (≈ 2 weeks)

| # | PR | Done when | Size |
|---|---|---|---|
| C3.1 | **Record links.** `record_decision` takes `supersedes` / `relatesTo`; new edges; superseded records drop out of briefings but stay in history. | Eval: a superseded decision is not briefed. | M |
| C3.2 | **Graph view v2.** Canvas/WebGL renderer for 5k+ nodes, zoom/pan, filter by kind, source, evidence, agent; time scrubber; cluster by file/directory; detail panel with version history. | 5,000-node fixture at 60 fps on a mid laptop; keyboard accessible. | L |
| C3.3 | **Spaces and teams.** Invite by GitHub username, roles (owner, member, viewer), move repositories between spaces, keys scoped to spaces. | Viewer cannot write; removed member loses access immediately. | M |
| C3.4 | **Dynamic project profile.** Per repository: active areas, standing decisions, recent failures, how checks are trending. Deterministic locally; optional model summary in the cloud. Shown in briefings and on the console. | Profile updates after new events; local version calls no model. | M |

### Phase 4: Ask, hosted MCP, developer tools (≈ 2 weeks)

| # | PR | Done when | Size |
|---|---|---|---|
| C4.1 | **Ask.** Chat over a space: AI SDK `streamText` through AI Gateway (default `claude-sonnet-5-5`), tools `search_memory`, `get_context`, `why`, `replay`; citations with evidence labels; save an answer as a note (labelled agent-reported). Per-space on/off, per-day cap. | Answers cite records; with Ask off, no request reaches the gateway. | L |
| C4.2 | **Hosted MCP.** Streamable HTTP at `/mcp`, OAuth 2.1 (MCP auth spec) or API key; same seven tools; writes land as cloud events and reach local stores on pull. | Claude Code and Codex connect with `setup <agent> --cloud`; cross-agent test runs against a preview. | L |
| C4.3 | **API keys and usage.** Create, scope, revoke keys; usage charts (events, asks, tokens). | Revoked key fails within 1 minute. | M |
| C4.4 | **One-line installs.** Console shows the exact command per agent and OS, copyable. | Snapshot tests for every agent × OS. | S |

### Phase 5: More connectors and launch hardening (≈ 2–3 weeks, ordered by demand)

- C5.1 Linear (issues → known issues/tasks).
- C5.2 Slack (messages saved by a reaction → notes).
- C5.3 Notion and Google Drive (design docs → notes anchored by path mentions).
- C5.4 Security review (security-reviewer agent + manual): tenancy, webhook signatures, token storage, SSRF in connectors, rate limits, CSP for the console.
- C5.5 Load test: 100k events per repo, 50 repos per space.
- C5.6 Status page, backups (Neon PITR), and data export from the console.

## 5. Risks

| Risk | Mitigation |
|---|---|
| The "nothing leaves the machine" promise is part of the brand | Opt-in per repository, client-side redaction, clear privacy page, local stays the default and fully featured |
| Multi-tenant data leak | Tenancy guard (C0.4), scoped keys, tests that fail closed, security review before launch |
| Projection drift between local and cloud | One projector package, golden-fixture tests in CI on both sides |
| Hosting and model costs | Ask is off by default with per-day caps; snapshots instead of re-projecting per request |
| Windows users (most users) | Device-flow login and sync covered by the Windows end-to-end workflow before every release |
| Scope (about 10 weeks) | Phase 1 is a usable MVP on its own; each later phase ships separately |

## 6. Decisions still open (yours)

1. Domain: `app.continuumgroup.dev` (assumed).
2. Free limits for the cloud (repos, events, Ask per day). Pricing stays out of scope unless you raise it.
3. Data residency: one US region to start (assumed).
4. Whether teammates' shared records (`.continuum-decisions.json`) should also flow through the cloud, or stay git-only.
