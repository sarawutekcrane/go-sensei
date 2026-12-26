# Go Sensei: permanent project instructions

`Go-Sensei-Claude-Code-GitHub-Master-Prompt-EN.md` is the authoritative specification. Read the relevant section before starting a phase. This file holds the rules that apply to every change.

## Scope and safety
- Work only in `sarawutekcrane/go-sensei`. Never read or change the owner's other repositories.
- The repository and site are public: no credentials, personal data, device logs or private notes.
- Ask the owner first for paid services, hosting providers, destructive operations, a licence for the owner's code, native/App Store work, public matchmaking, ranking or payments.
- Never force-push. Roll back with `git revert` or by re-running a known-good deployment.
- Before adding a third-party engine, model or asset, record its source, licence, version and SHA-256 in `THIRD_PARTY_NOTICES.md`.
- Report to the owner in Thai. UI is Thai first with an English option: every string goes in `apps/web/src/messages.ts` with both.

## Product rules
- Offline AI is an opponent only. Offline mode must not show hints, candidate moves, win rates, heatmaps, coaching or deep review, and must not send network requests for them.
- Name engines honestly. A fallback engine is never called KataGo. Never give an uncalibrated level a kyu/dan rating.
- Difficulty is separate from the installed model; changing it never triggers a download.
- Rules cannot change during a game. Do not present an estimate as an official score.
- Do not claim a device, feature or URL works until it was tested. iPhone/iPad results need a real device.
- Original interface and assets only.

## Layout
- `packages/rules`: pure deterministic rules, scoring and SGF. No DOM, no network. Interpretations are in `docs/RULES.md`.
- `apps/web`: React + Vite PWA, served from `/go-sensei/`, hash routing. `src/sw.template.js` is the service worker.
- `e2e`: Playwright tests against the production build.
- `docs/STATUS.md`: phase checklist, evidence and known limits. Update it with every feature.

Keep UI, rules, AI and networking separate. Pin dependencies exactly and commit the lockfile.

## Commands
```
npm ci
npm run dev          # http://localhost:5173/go-sensei/
npm run typecheck
npm test             # unit tests
npm run build
npm run test:e2e     # needs a build first; E2E_URL=<site> tests a deployed site
```

## Delivery
- Branch, open a pull request, merge when CI passes. A push to `main` deploys to GitHub Pages.
- `main` always holds the last playable version. Verify the live URL after each deployment.
