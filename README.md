# EinsUn Game Center

Board and card games for the browser, Thai first with English, original in its look and free to use. It is a prototype for personal use and friends. Go (หมากล้อม), Othello, Thai checkers, Makruk, chess, poker, Thai Dummy, Thai Pok Deng and Bingo are playable now. Status: [docs/einsun/PROJECT_STATUS.md](docs/einsun/PROJECT_STATUS.md).

**Play:** https://sarawutekcrane.github.io/go-sensei/

## What works now in Go
- Play against KataGo, which runs in the browser and loads by itself (12 MB the first time)
- Rooms for playing online with a friend or with whoever is there
- Two players on one device, on 9×9, 13×13 or 19×19
- Chinese (area) and Japanese (territory) rules, editable komi, handicap stones
- Captures, ko, superko, suicide checks, dead-stone and seki marking, agreed scoring
- Games saved on the device, replay, SGF import and export

The other eight games also open and play against the computer without a network once they were opened.

See [docs/STATUS.md](docs/STATUS.md) for what is in progress, how it was tested and what has not been tested. Rule interpretations are in [docs/RULES.md](docs/RULES.md).

## Development
Node 22.12 or newer.

```
npm ci
npm run dev
npm run typecheck && npm test && npm run build && npm run test:e2e
```

Every push to `main` is tested and deployed to GitHub Pages. To roll back, revert the commit on `main`, or re-run the deploy job of an earlier successful workflow run.

No licence has been chosen for this project's own code. Third-party components are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
