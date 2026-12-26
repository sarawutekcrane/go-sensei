# Third-party notices

Shipped in the website:

| Component | Version | Licence |
|---|---|---|
| React, React DOM | 19.3.1 | MIT, Copyright (c) Meta Platforms, Inc. and affiliates |
| IBM Plex Sans Thai (via Fontsource) | see `package-lock.json` | SIL Open Font License 1.1, Copyright IBM Corp. |

Full licence texts are in each package's folder after `npm ci`. Build and test tools are not shipped.

## Offline KataGo engine

Installed on the player's device only when they ask for it. Served unchanged from the npm package `xiaokuihua-engine-go` 1.0.0, pinned in `package-lock.json`.

| File | SHA-256 |
|---|---|
| `katago.js` (loader; its module footer is replaced at build) | `960bcf5f4fab1392fb5c0fc4533bfcd1a1463d6206ad3a21afbfd46095819acf` |
| `katago.wasm` | `dc92b0dc36bbeb53ee68131811a6a07cecb59e4144d1dc51603190234900dfab` |
| `go-net.data` | `1a8e05a4ea3fca20dab79410cbb566c760767fcdd2fa0b701cfe259a84cc8b04` |

- **Engine:** KataGo v1.15.3, MIT, Copyright 2019 David J Wu ("lightvector") and other authors. Source: https://github.com/lightvector/KataGo. Compiled to WebAssembly and modified by the package author; the changes and build scripts are in the package's `LICENSE.md` and `source/`.
- **Included in the engine:** Eigen 3.4.0 (Mozilla Public License 2.0, source at https://eigen.tuxfamily.org), zlib, ghc::filesystem and nlohmann/json (MIT).
- **Network:** `g170-b10c128-s1141046784-d204142634` from KataGo's g170 run, dedicated to the public domain under CC0: https://katagoarchive.org/g170/LICENSE.txt

**Provenance limit:** the WebAssembly file was compiled by a third party, not by KataGo's authors or by this project, and we have not rebuilt it from source. The network's name was read from the file itself, but its hash has not been compared with an official copy. Hashes are checked at build time and again on the device. The engine runs in a worker with network functions removed.
