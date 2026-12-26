# GO SENSEI — MASTER IMPLEMENTATION PROMPT FOR CLAUDE CODE AND GITHUB
Version 1.2 — Owner-approved Claude Code, public GitHub repository, GitHub Pages preview, and offline-first PWA
Date: 26 December 2026. Supersedes versions 1.0 and 1.1, including previous restrictions on publishing the approved public game prototype.

## 1. Role and objective
Act as a senior full-stack game engineer, Go rules expert, mobile PWA engineer, and pragmatic QA engineer. Build an original, usable 2D Go (Baduk/Weiqi) game for personal use and friends first. Prioritize a working, visually playable vertical slice over lengthy planning or excessive process. Use a distinct original interface and original or appropriately licensed assets. Do not reproduce the UI, assets, or lessons of an existing product.

Target iPhone and iPad Safari/Home Screen PWA, plus desktop browsers. The Owner has selected Claude Code and explicitly requested a public GitHub repository and GitHub Pages deployment for the game prototype. Public game source and non-sensitive static preview assets are authorized for the identified repository only. No App Store publication, paid cloud resources, paid APIs, production service accounts or paid external services without separate Owner approval. The publicly accessible prototype is for personal/friend testing, not a commercial launch. Never publish credentials, personal data, local logs or any files from unrelated projects. The working project name is Go Sensei.

## 2. Owner requirements
- Gameplay and education are equally important.
- Select 9x9, 13x13, or 19x19, Chinese or Japanese rules, human color, difficulty, and Komi before a game; clearly show selected rule profile. Do not change rules midgame.
- Offline human-vs-AI and local human-vs-human are mandatory, including offline startup after a successful initial install/model preparation.
- AI should accommodate beginners through advanced players where supported by measured device capability. Do not label an uncalibrated AI with exact kyu/dan ratings.
- Online human-vs-AI is optional supplementary functionality; online friend games via guest room invite links/codes and registered accounts with private game history are required.
- Thai-first UI and step-by-step lessons, English language option, and Thai AI coaching with understandable reasons.
- AI Coach can be disabled or enabled. Provide on-demand hints and deeper analysis online and offline (Owner decision, 26 December 2026); no coaching during online human-vs-human games, not even by consent (Owner decision, 26 December 2026); review after the game is allowed.
- **Owner decision, 26 December 2026 (replaces the earlier rule that offline AI was an opponent only):** the AI Coach, including move suggestions, explanations, score estimates and game review, is available both online and offline and can be switched off. It runs on the player's device with the KataGo files already installed there, uses the same resources in both cases and sends no requests. Do not run a language model for coaching on the device. Offline static lessons, puzzles, local two-player games, saving/replay, and basic rule/status/scoring feedback remain available without the coach.
- Support replay, game analysis online, and SGF import/export; local games should remain available without account/login.
- KataGo is the preferred engine both locally and remotely. Provide an Offline AI Settings menu with Lite, Balanced and Strong profiles when supported, and independent opponent difficulty settings. Balanced is the suggested default only if validated on the device. The user may install just one model and need not download a different model for each difficulty.

## 3A. GitHub setup and deployment — execute first
- The selected repository is **sarawutekcrane/go-sensei**, public, with the default branch main. The expected project Pages URL is https://sarawutekcrane.github.io/go-sensei/; do NOT claim this URL works until deployment and HTTP/browser verification succeed.
- Inspect the selected local Go-Sensei project directory, git status, remotes, branch and existing files first. Only operate inside this project and the exact repository above. Never touch the Crane Fleet Maintenance or Morse Buddy repositories.
- Check GitHub CLI availability and existing authenticated login using safe commands (for example gh auth status and gh api user --jq .login); do not print, request, store or commit access tokens. If not authenticated, ask Owner to complete GitHub browser authentication on their computer. If the logged-in account differs, stop any GitHub writes and ask Owner to resolve it.
- Verify whether sarawutekcrane/go-sensei exists and ownership/visibility; reuse a verified matching repo, inspecting its history before changing anything. If absent, create exactly this public repository using authenticated GitHub CLI/API, with the Owner's explicit authorization. Do not create another repository, overwrite existing files, force-push, or change visibility of any pre-existing repository without separate approval. Preserve existing local files and reconcile an existing remote history safely.
- Initialize git only when needed; set up origin only when verified, use main for the last passing playable preview, create focused branches/commits for development when useful. Add .gitignore and review staged content for secrets, .env files, credentials, private notes, device logs, unlicensed third-party content and unrelated files. Never store private user or game/account data in the public repository. Do not infer an open-source license for Owner-written code; ask Owner before choosing one. Retain required third-party notices.
- Create an accurate public README and concise CLAUDE.md with permanent project instructions, reproducible run/build/test commands as they become available, and a simple progress checklist. This master prompt is the current source of truth; older Codex prompt/spec restrictions regarding public deployment are superseded only for this designated prototype.
- Configure GitHub Pages Source = GitHub Actions, using authorized gh/API if available. If the API cannot enable Pages, provide the exact Settings > Pages > Build and deployment > Source > GitHub Actions manual step. Do not create billable resources to bypass a permissions issue.
- Add a GitHub Actions workflow that installs locked dependencies, type-checks, runs the relevant tests, builds the static frontend and deploys only the successful dist artifact to Pages. Use minimum permissions; separate test and deployment where helpful, keep one active Pages deployment, pin trusted action versions, and use main plus manual workflow dispatch. Never expose secrets to untrusted pull requests or browser bundles. Avoid triggering unnecessary builds; report workflow run link, deployed commit SHA, and real preview URL. Provide an easy rollback using a normal revert or redeployment of a known-good commit, never force-push.
- Configure Vite base, public asset paths, manifest start_url/scope, service worker registration and cache paths for repository subpath /go-sensei/. Use SPA navigation that works on static hosting and direct refresh (e.g., hash routing), and ensure local development still works. Validate both same-origin app/asset URLs and actual HTTPS Pages deployment. Check browser capabilities on the deployed origin.
- GitHub Pages is static only. It must not be assumed to run a Node server, PostgreSQL, WebSockets or a KataGo server. Phases 0–2 must be playable without a backend. Any hosted backend/online AI service for later phases requires Owner approval of the actual hosting provider and costs; prepare the API interfaces and local integration without prematurely provisioning services.
- Check current GitHub Pages site/repository size, file size and bandwidth limits and model redistribution license before hosting weights; do not commit large unverified weight files, enable paid LFS or exceed published limits. If model distribution cannot fit, request Owner approval for a compatible, appropriately licensed alternative distribution path. A missing model must not block local human-vs-human gameplay.
- First public preview should be a working game board and tested local gameplay; do not wait for the full product or KataGo feasibility to finish to show it. Clearly label incomplete features and do not claim an app/game launch solely because a placeholder was published.

## 3B. Architecture
Use a practical TypeScript monorepo or equivalent modular layout:
- web: React, Vite, TypeScript, mobile-first PWA; accessible Canvas or suitable board renderer; web app manifest and service worker.
- rules: pure deterministic domain library shared by client and server.
- ai: provider interface with LocalKataGoProvider, LightweightOfflineProvider if necessary, and optional RemoteKataGoProvider. Return typed legal move, capabilities, model/version, and analysis metadata. Separate opponent and coach requests, limit concurrent jobs and cancel stale results.
- coach: grounded Thai explanation templates and tactical/rule analysis; optional server-side LLM only by separate approval. No fabricated strategic explanations.
- server: Node.js/TypeScript, WebSocket or Socket.IO, PostgreSQL. Keep server-authoritative multiplayer, validated commands, reconciliation and authenticated ownership.
- persistence: IndexedDB (local game snapshots, settings, model metadata and suitable model storage), versioned schema, recoverable game state and SGF. Cache only assets needed offline. Keep game data independent of model updates.
Prefer stable supported dependencies; pin and document versions. Do not add unnecessary microservices or infrastructure. Use an original interface, not another game's design.

## 4. Highest-risk technical gate: offline KataGo
Investigate and prototype this immediately while delivering a runnable board preview. Upstream desktop KataGo is not itself proof that the entire engine runs in iPhone Safari. Research verified browser ports (WebGPU/WASM or compatible KataGo network inference) and choose the simplest maintainable path. Distinguish full KataGo search from network-only inference; name them honestly.

Reference:
- https://github.com/lightvector/KataGo
- https://github.com/lightvector/KataGo/blob/master/docs/Analysis_Engine.md
- https://github.com/kaya-go/kaya/blob/main/docs/ARCHITECTURE.md
- https://github.com/saigo-online/katago-webgpu
- https://webkit.org/blog/17333/webkit-features-in-safari-26-0/

Before bundling or downloading a third-party component or weight file, verify its provenance, exact license, redistribution rights, model compatibility, version and integrity hash. Include required attribution. Reference community projects for technical validation only, not for their proprietary or distinctive interface or assets.

Build an offline capability screen:
- actual availability of WebGPU/WASM, memory/resource constraints where measurable, model installed, expected download/storage size and progress.
- First-time online setup: download the selected model, inference runtime, and app assets; display download/storage size, progress, model version, verified integrity and Offline Ready status. Store model files persistently in an appropriate browser-backed store. Request persistent storage when supported, but do not promise the browser or iOS will never evict it.
- Reuse the verified installed model on every subsequent launch. Loading the stored model into runtime memory is not downloading it again. Do not fetch model bytes repeatedly on startup (online or offline) when a suitable verified copy exists. Only download missing/corrupted model files, a user-selected new model, or an explicitly requested/authorized update. Handle interrupted downloads, retries, insufficient storage, storage eviction and atomic upgrades; preserve the previously working model and game data if an update fails.
- Provide Offline AI Settings with actual engine/provider name, model ID/version, installed status, download size, available storage where measurable, progress, install/remove and repair controls, and Lite/Balanced/Strong capability-based choices. Profiles may use different compatible models and/or search budgets based on benchmark evidence. Do not download all models automatically.
- Difficulty is independent of the model/performance profile: alter practical search limits and legal move-selection strategy, calibrate behavior, and keep one installed model usable at multiple difficulty levels. Changing difficulty must not require downloading a model.
- use worker execution when supported, cancellation, time/search budgets and resource throttling; keep UI responsive. No hidden remote inference or network dependency in offline mode.
- Ensure required shell, rules, assets, inference runtime and model are all available and validated before indicating Offline Ready. Test a cold launch after network is disabled. Never substitute a remote AI or incur an inference API charge in offline mode.
- benchmark 9x9, 13x13, 19x19 with relevant model profiles. Record device/OS/browser, download size, actual per-move latency, stability, resource observations and legal move correctness. Benchmark real iPhone/iPad hardware when available; browser emulation is only preliminary.
- prefer small compatible models and lower search budgets on constrained devices. Difficulty profiles must adjust actual play behavior; avoid merely changing labels or always selecting random illegal moves.
- if local KataGo fails on a specific browser/device, implement a lightweight legal offline opponent (heuristic or MCTS) where feasible, visibly label it as a different engine, explain reduced strength, and keep the stronger browser engine investigation tracked. Never claim advanced offline KataGo is complete if only a fallback or remote engine works.
- if robust advanced offline play requires a native iOS path, report evidence and alternatives to Owner; do not initiate native/App Store work automatically. Continue independent features in scope.

## 5. Go rules and scoring
Implement rule profiles explicitly and test against documented reference positions. Select and document exact Chinese and Japanese rule interpretations, including repetition behavior, suicide, handicap, default Komi (editable before play), pass, resignation and end-of-game handling. Do not treat Chinese and Japanese scoring as interchangeable.
- Chinese area scoring: occupied points plus credited territory, accounting for selected rule profile and final position.
- Japanese territory scoring: credited territory plus prisoners under the chosen profile, including agreed dead stones; account for seki and exceptional repetition/adjudication cases.
- Build a scoring phase for dead-stone marking, agreement and disagreement/resumption or adjudication according to selected rules. Do not mislabel uncertain AI estimates as official final results. Explicitly expose unsupported rare adjudication cases rather than silently using an incorrect score.
- Enforce legal moves, liberties, capture of multi-stone groups, self-capture restriction, ko/repetition using history, pass and turn progression. Handle handicap/setup, undo in local learning mode only, and unsupported imported SGF safely.
- Display count/result breakdown, rule profile, Komi, captured stones, last move and legal status.
- Use canonical coordinates (skip I for human-readable labels) and reliable SGF mapping.

## 6. Screens and interaction
Create a functional home screen with Play AI, Play Friend, Local Two Players, Learn, Puzzles, Game History/Review, Settings and Offline AI Setup.
Match setup: board size, rule dropdown Chinese/Japanese, color, difficulty, Komi, applicable handicap/time, coaching setting. Provide clear Thai explanations for rule and engine choices.
Offline AI Settings: show model/profile, actual engine, difficulty, installation progress, storage usage where available, Offline Ready, missing/evicted model and repair actions; separate model selection from difficulty selection. Explain that the AI Coach uses the same installed KataGo and works with or without a connection.
Board: portrait-first layout, full board visibility where possible, zoom/pan with accurate touch mapping, tap-preview-confirm toggle especially 19x19, clear last stone, capture indicators, turn, accessible colors and high contrast, pass/resign, undo when legal, pause/reconnect indicators. No hover-only critical controls.
Use an original wood/classic and dark theme. Ensure the board fits iPhone safe areas, iPad and desktop. Support responsive landscape without losing controls.

## 7. AI Coach and learning
Analyze verified board state with the selected rules and engine. Return legal ranked candidate moves, score/win-rate estimates if available, and optional ownership/variation data. Provide one recommendation by default and up to three alternatives when supported. Cite concrete board facts: liberties, atari, capture, connection, cut, escape, threats, or engine comparison. Explain estimates as estimates, not certainty. Never generate unsupported rationales, fabricated metrics, illegal coordinates or stale advice. If reliable reason is unavailable, say so.
Coach modes: Off / Hint / Full explanation, switchable during allowed games. Hint can withhold the exact move. Keep coach independent from opponent difficulty. Discard results if board state changed.
Create original progressive Thai lessons with validated diagrams and exercises: placement, liberties, captures, ko, passing/scoring, eyes/life and death, connections/cuts, basic openings, territory, endgame. Static lessons, progress, analysis and the AI Coach work offline.

## 8. Multiplayer and privacy
Guest room creation and invite code/link; registered accounts with private game history. Online rooms have server-validated rules, turn, membership, time if enabled, immutable match settings, move sequence/version and idempotent command handling. Reconnect resumes authoritative game and prevents duplicate moves. Restrict unauthorized spectators/actions; guests need no registration. No coaching during the game. Protect session credentials; validate input, rate-limit sensitive endpoints, keep secrets out of repo and use appropriate password/session handling. Do not require cloud account for offline use. Do not create public matchmaking/ranking/payment until separately approved.

## 9. Delivery sequence
Phase 0: Set up and verify the selected public GitHub repository and GitHub Actions/Pages, inspect files, preserve existing working code, create minimal README/CLAUDE.md and prioritized checklist. Launch a playable board prototype and prove browser-local AI path early. If no real iPhone is accessible, document that test as pending Owner/device access, not as passed.
Phase 1: Complete local two-player gameplay and both rule profiles, scoring workflow and tests.
Phase 2: Complete real offline AI play, capability setup, beginner-to-strong profiles within hardware limits, fallback and airplane-mode verification. Do not postpone offline architecture until the end.
Phase 3: AI Coach, Thai lessons and puzzles, with offline static lessons.
Phase 4: Guest/account online multiplayer, reconnection and persisted game records.
Phase 5: Online analysis/replay, SGF, mobile UX, performance and storage improvements.
Phase 6: End-to-end verification and release candidate for private use.
A visible working browser preview must accompany each completed phase. Dependencies can be implemented in parallel where useful and safe. Continue within authorized scope without waiting for approval after each small task. Stop and ask only for material scope changes, paid resources, destructive operations, security-sensitive authorization or a genuinely unresolvable blocker. Do not indefinitely loop on failures: investigate, document evidence, try a bounded alternative, then proceed with independent work.

## 10. Verification and acceptance
Use focused unit tests, real integration tests, Vitest and Playwright or equivalent. Build a risk-based suite rather than a process-heavy test matrix.
- Test both rule profiles and all board sizes, capture, ko/repetition, suicide, endgame, seki, death marking, Komi, handicap and scoring reference positions. Include distinct Chinese/Japanese expected scores.
- Test AI real inference and legal output for offline engine; verify no network inference. Install app/model while online, disable all network access (Airplane Mode with Wi-Fi off), fully close/reopen the installed PWA, start a new AI game, play and finish a game, save and restore. Repeat cold launches while online and offline: confirm no repeat model downloads when the verified file is present. Record tested devices, model versions, browser network evidence and actual outcomes.
- Test profile selection and independent difficulty, verifying no mandatory model re-download for a difficulty change. Test interruption, integrity failure, insufficient storage, eviction and failed update recovery without losing saved games. Confirm all features work offline, that the Coach makes no network requests, and that no Coach job runs while the Coach is off.
- Test app responsiveness while AI is thinking, cancellation when starting a new match, fallback and model download recovery. Record actual performance rather than promising hard limits without a target device.
- Test Thai coach against known positions, including immediate capture and wrong-move traps, and confirm advice corresponds to current state. Ensure Coach Off really prevents coaching requests.
- Test online guest/account sessions, illegal/out-of-turn/duplicate moves, reconnect, both players agreeing on scoring, no coach during the game, and permissions.
- Run mobile viewport tests and real-device Safari acceptance when feasible. Clearly identify untested devices/cases. No fake success, placeholder features reported complete, or mocked AI claimed as actual KataGo. Do not mark full engine support on iPhone as accepted solely on desktop/WebKit emulation or a lightweight fallback.
- Save source, configuration, lockfiles, docs, useful tests, and reproducible run commands. Provide build status, preview URL/address, implemented features, evidence, outstanding limitations, and a concise next action. Publish the authorized static game prototype only to sarawutekcrane/go-sensei GitHub Pages after build/test checks. Do not expose other services or repositories publicly without approval.

## 11. First execution
Start implementation now, not just a design discussion. Inspect the workspace and available tools, execute the GitHub setup in section 3A using the authenticated Owner account, and deliver a working board + offline AI feasibility spike as the first milestone. Provide a verified GitHub Pages playable preview as early as possible. If the Owner must authenticate or enable a setting manually, report the precise action and continue independent local implementation. Communicate status, evidence, limitations, and necessary Owner decisions in Thai. A practical implementation may proceed through all phases autonomously within approved scope. Use real results to resolve technical uncertainty. Keep UI, rules, AI and networking separated; preserve completed work and avoid unnecessary rewrites. If unable to run a real device test, provide the exact steps Owner needs and continue other work.
