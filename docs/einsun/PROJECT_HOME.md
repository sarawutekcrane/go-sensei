# EinsUn Game Center — Project Home
**Documentation baseline v1.0 — 26 December 2026 (Asia/Bangkok)**  
**Gate: DOCUMENTATION ONLY. Owner has not authorized implementation, GitHub writes or deployment by this delivery.**

> **Updated 28 December 2026 (P2 in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** coaching, lessons, puzzles, Go's offline mode and board coordinates are removed; app-wide settings are only on the settings page; the next hand at a card table is started by hand. P2 wins wherever this file says otherwise.
>
> **Updated 28 December 2026 (P3 in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** people play with a nickname of 1 to 8 characters. Accounts, friends, statistics, ratings, leaderboards, Ranked and matching by skill are on hold, with their code kept, until the owner approves their return. Requirements and tests about them do not apply meanwhile.
>
> **Updated 28 December 2026 (PD in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** Thai Pok Deng is the eighth game, with 64 decisions of its own.
>
> **Updated 28 December 2026 (BG in [OWNER_DECISIONS.md](OWNER_DECISIONS.md)):** Bingo with 75 balls is the ninth game, with 50 decisions of its own.

## Mission
Extend the existing Go Sensei project into one bilingual, responsive, free-to-operate game center. Keep Go intact; ship six original game implementations one at a time. No paid service, real-money gambling, chat, spectators, tournaments or achievements.

Existing repo: https://github.com/sarawutekcrane/go-sensei  
Existing online worker (previously enabled in Owner dashboard): https://go-sensei.sarawut-ekcrane.workers.dev  
Existing Go UI: hosted via GitHub Pages per prior conversation; exact live URL, branch, latest commit and functionality require verification. Do not replace an existing direct URL with a breaking redirect or assume the server remains healthy.

## Read order
1. [OWNER_DECISIONS.md](OWNER_DECISIONS.md) — source of approved decisions, 269 unique IDs.
2. [REQUIREMENTS.md](REQUIREMENTS.md) — consolidated SRS and consistency policy.
3. [GAME_RULES.md](GAME_RULES.md) — rules profiles and explicit rule gates; approved Dummy v1.0.
4. [ARCHITECTURE.md](ARCHITECTURE.md) — proposed architecture, data, quotas, security.
5. [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md) — one-game-at-a-time sequence and release authority.
6. [ACCEPTANCE_CRITERIA.md](ACCEPTANCE_CRITERIA.md) — traceable tests and gates.
7. [PROJECT_STATUS.md](PROJECT_STATUS.md) — initial status, gaps and reporting template.
8. [CLAUDE_PROMPT.md](CLAUDE_PROMPT.md) — short English master instruction for a later authorized start.

Owner summary is supplied separately in Thai. No repository write or deployment was performed to produce this package.

## Governance and precedence
Owner decisions (including later F and D refinements) govern. Specific later decisions override general earlier ones. SRS consolidates, does not expand scope. Proposed technical decisions are delegated to Claude, subject to safety, compatibility and cost. If there is a material rule ambiguity not settled in these docs, record it, present a minimal decision to Owner before activating that behavior; do not invent a rule or reopen already approved choices. Update this register only with explicit Owner change approval. Technical details and test evidence go in the appropriate implementation/status document. Owner alone authorizes initial live release of a new game. ChatGPT is independent reviewer; Claude sole primary writer per change.

## First step AFTER Owner issues explicit start authorization
Inspect actual current repo, AGENTS.md, deployed Go UI and worker, build commands, dependencies/licensing, previous test evidence and verified current free quotas. Capture known-good baseline and URL map. Report what is known vs untested. Only then use the roadmap. Do not deploy merely because these documents exist.
