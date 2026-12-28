# Architecture and Security — proposed implementation baseline
> **Updated 28 December 2026 (P3 in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** people play with a nickname of 1 to 8 characters. Accounts, friends, statistics, ratings, leaderboards, Ranked and matching by skill are on hold, with their code kept, until the owner approves their return. Requirements and tests about them do not apply meanwhile.

**v1.0 | 2026-12-26** | Nonbinding technical design within Owner decisions. Verify actual repo and service configuration before applying. No code or deployment is authorized by this document.

## A. System layout
Existing GitHub repo go-sensei, existing production Worker. Reuse existing monorepo package boundaries; prior observed root uses npm workspaces (packages/*, apps/*), server located apps/server, npm run deploy script and wrangler.jsonc previously bound GameRoom via SQLite Durable Object. Treat those as historical observations, re-read latest repo rather than assume. Previously enabled Worker URL go-sensei.sarawut-ekcrane.workers.dev is not proof of current live health. Frontend remains existing host/URL with a backward-compatible route map; do not rename repo, change deployment targets/domain/billing, or destroy existing room namespaces merely to rebrand.
```mermaid
flowchart TD
 U[Mobile / desktop Browser or PWA] --> H[Existing web host: hub and lazy game routes]
 H --> L[Local rules, UI and Web Worker AI, offline storage]
 H --> W[Existing Cloudflare Worker: auth, API, routing, quotas]
 W --> R[SQLite Durable Objects: per-room authoritative state + WSS]
 W --> D[D1: identity links, profiles, friends, match summaries, rating]
 R --> D
 W --> A[Approved free auth provider: Google and email]
 W --> O[Owner-only Admin with limited telemetry]
```

### Separation of components
| Component | Responsibility |
|---|---|
| UI shell | Router, i18n, themes, responsive navigation, loading, game availability, account/lobby/admin views |
| Game plugin | Stable game ID, rule version, typed actions, initial state, apply/legal terminal/result/project functions, optional AI capability; separate implementation/testing |
| Shared online transport | Versioned messages, authenticated participant, room lifecycle, reconnection, clock, idempotency, match completion; game-neutral |
| Client offline runtime | Local game adapter, offline download/version manager, settings and saves; device AI worker stops on route/unmount; no trusted ranking |
| Worker | Authenticate, authorize, validate schema and origin, route by scoped room ID, rate-limit, summary read/write orchestrator; thin HTTP path |
| Durable Objects | Per-room serialized state machine, authoritative turn/order/clock, card RNG, connected identity mapping, persistence and scoped projection, event sequencing, retry-safe result outbox |
| D1 | Durable profiles, friendship, ratings, aggregate/summary stats, moderation and retention; schema version migration |
| Auth adapter | Reputable free managed provider verified to support Google + email and account lifecycle; no own password scheme without separately approved necessity |

Implementation ownership: one writer per change. Avoid wholesale rename/rewrite and avoid premature microservices. Use shared code for rule validation where appropriate, but do not deliver server-only card/deck code/data as public JS. Choose open-source libraries after license/security/performance review. Use legally usable 2D graphics, fonts and original/noninfringing sound effects. No paid asset or sponsored service.

## B. Room/session protocol
Proposed envelope fields `protocolVersion, ruleVersion, roomId, gameId, matchId, actionId, expectedStateVersion, actionType, payload`. Derive actor identity from validated session/room credential, never trust client actor or result fields. Typed allowlists and bounded payloads; reject unknown game/rule/phase/action; duplicate actionId safe, reject stale version with scoped resync. Authenticate WSS upgrade and room join; strict origin allowlist and correct CORS (not sole auth), no global room broadcasts of raw state. Use opaque short-lived invitation capability/code with expiry, rate limits, room policy; seat token separate from invitation; only admitted participant gets authorized projection. One active control connection/seat or a deterministic rebind; stale tab commands rejected. Lobby can return safe metadata (game/occupancy, not participant card contents or private codes). No spectator channel. Private room cannot be enumerated. For public rooms provide safe discovery and bounded polling or event subscriptions. No chat endpoint.

Connection lifecycle: server tracks role, current active seat, grace, disconnect timestamp, authenticated reconnect and versioned snapshot; Casual grace configurable, Ranked=60s. Heartbeats only as necessary, exponential backoff/jitter, bounded retries; avoid high-frequency status polling. Investigate WebSocket Hibernation for idle cost, versioned connection attachments and alarms. Timer based on server deadline, not per-second database writes; client renders local countdown using snapshot, server adjudicates deadlines. Pause only legal unanimous Casual/private; no Ranked pause/undo. Host transfer after grace, deterministic eligible human seat; never transfer to arbitrary unauthenticated actor. Avoid destroying live state during rollout; graceful drain/resume or version compatibility. Define bounded idle TTL and retention grace for rooms; cleanup only terminal/expired rooms, not active. No-clock still needs abandoned-room policy; validate before public release. F.7 capability flag for online AI: only trusted engine that can operate in quotas; if unavailable, disable mixed/online AI, retain local AI/human modes when ready, mark incomplete. No secret outsourcing to opponent client.

## C. State ownership and storage (conceptual, Claude may adapt)
| Entity | Example fields and constraints |
|---|---|
| accounts/identities | opaque user ID, auth subject+provider unique, minimal contact only if needed, account status, created/deletion status; do not duplicate raw passwords/tokens |
| profiles | user ID, display name, avatar preset/safe provider URL, privacy flags; no email public |
| friends | sender/recipient canonical pair, status requested/accepted/blocked, uniqueness; explicit mutual acceptance |
| game_ratings | user, game, rules/rating-system version, rating, Ranked count, last Ranked timestamp; new game 1200, preserve Go scheme |
| monthly_activity | user/game/month key with participation; leaderboard uses CURRENT rating for participating account; Asia/Bangkok month recommended; indexed read |
| aggregate_stats | user/game/opponent category, result counts, duration/sum where necessary; separate AI/mixed/human; no detail moves |
| match_summaries | immutable match ID, game/rule version, mode, eligible outcome, UTC timestamps, duration, summary score, expiry at 90 days (index expiry), no hidden hands/raw full event log |
| match_participants | match ID+user/guest anonymous key, outcome, rating delta if eligible, unique keys; privacy/expiry/deletion policy |
| result_receipts | idempotency receipt keyed unique terminal match ID and scoring revision, non-personal where possible, retention compatible with retry/restore; never re-award after deleting match summary |
| reports/admin_events | limited category, target reference, timestamps, reviewed status; protected, minimal retention, only necessary text/evidence; no secrets |
| room DO state | room ID, mode/game/version, host/seat ids, clock/pause, stage, RNG-derived private deck/hand, per-participant public/private projection, score ledger, sequence, terminal result/outbox; active only plus bounded recovery |
| local device | versioned per-game saves and settings, cached engine assets, guest stats tagged unverified; no auth token caches in PWA assets; safe migration |

Server-to-D1 result pathway: DO commits terminal event with stable result ID once, retry-safe outbox; D1 updates result receipt, match summary, both rating changes and aggregate counts in transaction/batch with appropriate atomic guarantee; explicitly test retries, races, lost acknowledgements, and deletion concurrency. No distributed transaction assumption. If D1 unavailable retain bounded pending result, prevent duplicate matches/rating update, show pending and reconcile; no fabricated final ranked score. Month participation and rating update consistency tested. Initial Elo expected E_A=1/(1+10^((R_B-R_A)/400)); score S=1/0.5/0; delta K(S−E), documented K/rounding and fixed policy before Ranked release. Use server-authoritative result only and anti-farming central matching. No assertion of perfect cheating detection; signals reviewable, avoid punishing solely from one anomaly.

## D. Privacy and abuse
Threat model: malicious clients changing action/actor/score, leaked URL, stale/duplicate messages, multi-tab races, collusion, automation/spam, hidden-card leakage via state, logs, network, reports, bot inputs, snapshots, cached data, replay/offline data, untrusted dependencies. Reject server-side actions on authorization/invariants; use secure shuffle with unbiased sampling; never send full deck/hands except each player's own authorized view and permitted showdown. Bot gets separate explicit projection with public info + own hand only; no shared state API exposing all cards to bot decision maker. Public discards and legal action indicators must not disclose unknown opponents' private cards. Cryptographic sessions and least privilege; choose secure token/cookie strategy, CSRF protection as applicable, origin checks, session expiry/revocation, auth email verification/recovery, no logging passwords, OTPs, auth tokens, personal data unnecessarily or hidden cards. Bind Owner admin to verified stable user identity server-side, deny everyone else, audit narrow destructive actions. No client-only admin flag; no debug endpoints in production. Report abuse with reason and safe context; block/rate-limit signins/matchmaking/join/actions; separate abuse controls from disability or occasional disconnect; human review for sanctions. Profile visibility scoped by privacy setting; unauthorized requests return safe errors. Deletion privacy: remove profile/identity link, sessions and associated personally identifying records, revoke provider link where supported, anonymize only truly nonidentifying aggregate, honor deletion on future restore. Document any legally relevant retention with Owner; no claim of legal certification.

## E. Free-tier resource envelope (prior official documentation, verify on actual account and current product docs before any deployment)
| Meter | Reference allowance previously reviewed | Operational note |
|---|---:|---|
| Workers Free | 100,000 requests/day; 10 ms CPU per HTTP request | Worker thin; budget CPU, no heavy AI in request path |
| SQLite Durable Objects Free | 100,000 counted requests/day; 5M rows read/day, 100k rows written/day, 5 GB combined SQL storage; separate duration and other limits | Meter WebSocket/alarm/storage as documented; measure per room/hour, duration limits too |
| D1 Free | 5M rows read/day; 100k rows written/day; 5 GB total, 500 MB/database | Index queries, aggregate, retire expired results |
| Workers Builds Free | 3,000 build minutes/month, 1 concurrent build (prior reviewed) | Reuse evidence, no build loops |

References: https://developers.cloudflare.com/workers/platform/limits/ ; https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/ ; https://developers.cloudflare.com/durable-objects/platform/pricing/ ; https://developers.cloudflare.com/d1/platform/pricing/ ; https://developers.cloudflare.com/d1/platform/limits/ . These were reviewed in prior design discussion; not an account audit or promise of capacity. Verify current free plan, all applicable limits including DO duration, reset windows, email delivery/auth quotas, other account usage and hosting limits; never assume requests = players or games. Measure representative create/join/move/idle/reconnect/end/AI, estimate peak and sustained loads; cap new rooms/AI or pause affected functions before depletion; reserve for ongoing games/reconnection when possible. Warning thresholds 70/85/95% are proposed, only display actual metrics that can be reliably obtained; indicate estimate/staleness. No privileged API token embedded in browser. Guest offline unaffected if cached; user-friendly rate limit/service unavailable status. No automated paid fallback, spending cap not a substitute for free-only. Use static/asset caching, lazy loading, batching, indexed queries, compact snapshots, and cleanup. Cloudflare deployment must not require paid upgrade; if impossible, stop affected work and ask.

## F. Operational safety
Separate test and live bindings (DO/D1, data, auth callback/test users, worker config), isolate test emails/users, never load production tokens into test. Use Local Mock/Miniflare as applicable and bounded free remote tests only when needed. Use versioned migrations, additive/backward-compatible schema changes, validated backup+restore and rollback. Snapshot last known good commit, build and production version; compatibility adapter for active sessions. Keep secrets as server-managed bindings; repo .gitignore and secret scanning; no token sharing or exposure in docs/logs. Feature flags default OFF for unreleased game and unready functionality; activation owner gate initial release. If deploy fails, roll back app version ONLY with compatible schema/room state; otherwise stop, restore from tested backup or forward fix with explicit approval for data-risk. No destructive reset, no live load testing without scope. Keep essential log only, bounded retention, report error counts and anonymized diagnostic IDs. Admin tools not required for first offline slice; essential security gates before online rollout.

## Bingo on the shared card table (BG, 28 December 2026)
- `packages/bingo` holds cards, patterns and the round, without DOM or network. `packages/cards/src/table.ts` runs it like the card games, on the device and in the Durable Object `BingoRoom` (binding `BINGO_ROOMS`, migration `v10`, address `/bingo/rooms`).
- A game in which everyone acts at once has a `live` part: when it moves on by itself, who may do what (host, caller, private room), which changes concern others, and what happens when someone leaves. Turn games do not have it and run as before.
- The 75 balls of a round are shuffled on the server when the cards are dealt. A view holds the balls that are out, the player's own cards and marks, and other people's cards only for winners after the round. How close others are is not sent.
- Drawing names the number of balls already out, so a repeated or late request draws nothing. Who may draw is checked by the seat's secret.
- Marks concern only their owner: they are answered to that player alone and written at most every five seconds, or with the next step of the table. A ball, a bingo and a stage are each one stored step.
