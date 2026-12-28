# Third-party notices

Shipped in the website:

| Component | Version | Licence |
|---|---|---|
| React, React DOM | 19.3.1 | MIT, Copyright (c) Meta Platforms, Inc. and affiliates |
| IBM Plex Sans Thai (via Fontsource) | see `package-lock.json` | SIL Open Font License 1.1, Copyright IBM Corp. |

Full licence texts are in each package's folder after `npm ci`. Build and test tools are not shipped.

## Stockfish, the chess opponent

Two files of the npm package `stockfish` 19.0.2 (package SHA-256 `0b56a53aac1f99c7581b04de1b0f9a0a34de4a85193691b1dce613aa43938cbe`), served unchanged from `stockfish/`.

| File | SHA-256 |
|---|---|
| `stockfish-19-lite-single.js` | `2ecba87750dc4dbd47085c1975610980f0cedba87ebab2e47a91f43ba5c3404c` |
| `stockfish-19-lite-single.wasm` | `ee4f115bdb2d32cadf96cada104a05b5ec257d7ad6f57582190b49bc71f096de` |

- **Licence:** GNU General Public License v3; full text in `apps/web/licenses/GPL-3.0.txt` and on the site's licence page. Stockfish.js 19 (c) 2026 Chess.com, LLC, based on Stockfish by T. Romstad, M. Costalba, J. Kiiski, G. Linscott and other contributors. Network by Chris Bao (sscg13).
- **Source:** https://github.com/nmrugg/stockfish.js and https://github.com/official-stockfish/Stockfish
- **How it is used:** as a separate program in its own thread, spoken to in text by the UCI protocol. No code of this project is part of it or linked with it, and this project's own licence is not changed by it.
- **Provenance limit:** compiled by the package's author; not rebuilt here.

## The voices of Bingo

`apps/web/src/voice/bingo-th.bin` and `bingo-en.bin` hold 75 short MP3 recordings each, one for each number. They were made for this project with free speech software on 28 December 2026. That software and its models are not shipped.

| File | SHA-256 |
|---|---|
| `bingo-th.bin` | `7f105c2011c16d6e7b1b83af8ebe825fb025cb52903117d9199db5988f804884` |
| `bingo-en.bin` | `46a1f2b37d0d26e3d63075570e58367d7583e5ddfaa4c7efcbf65fefda0ced05` |

- **Thai:** MakHamTTS, voice "Paradee", from the PyPI package `pythaitts` 1.0.0 (wheel SHA-256 `3dfb6fe8363792c16418d4f5b83f9eeb8b7c9febd164662d4b6d46ee63292452`, model `paradee_thai_int8.onnx` SHA-256 `ad179a2c11b54b1185e84d9c0b759a57058588405620f12163084aaad250813d`). Apache License 2.0. Source: https://github.com/wannaphong/MakHamTTS and https://github.com/PyThaiNLP/PyThaiTTS
- **Open question about the Thai voice:** its authors trained it on speech made with OmniVoice, whose model is reported to be for non-commercial use only. Whether that reaches this voice was asked in the project's first issue and not answered. This site is free and earns nothing; look at it again, or replace the recordings, before any commercial use.
- **English:** Piper voice `en_US-kristin-medium` (model SHA-256 `f9a5c375c70ddc33ccdb3969c76a4d7cc5255ac08119a312b0034a1d07041be6`), trained from the start on LibriVox recordings in the public domain. Source: https://brycebeattie.com/files/tts/ and https://github.com/k2-fsa/sherpa-onnx (release `tts-models`)

## KataGo engine

Loaded in the browser when the player chooses AI, and kept on the device. Served unchanged from the npm package `xiaokuihua-engine-go` 1.0.0, pinned in `package-lock.json`.

| File | SHA-256 |
|---|---|
| `katago.js` (loader; its module footer is replaced at build) | `960bcf5f4fab1392fb5c0fc4533bfcd1a1463d6206ad3a21afbfd46095819acf` |
| `katago.wasm` | `dc92b0dc36bbeb53ee68131811a6a07cecb59e4144d1dc51603190234900dfab` |
| `go-net.data` | `1a8e05a4ea3fca20dab79410cbb566c760767fcdd2fa0b701cfe259a84cc8b04` |

- **Engine:** KataGo v1.15.3, MIT, Copyright 2019 David J Wu ("lightvector") and other authors. Source: https://github.com/lightvector/KataGo. Compiled to WebAssembly and modified by the package author; the changes and build scripts are in the package's `LICENSE.md` and `source/`.
- **Included in the engine:** Eigen 3.4.0 (Mozilla Public License 2.0, source at https://eigen.tuxfamily.org), zlib, ghc::filesystem and nlohmann/json (MIT).
- **Network:** `g170-b10c128-s1141046784-d204142634` from KataGo's g170 run, dedicated to the public domain under CC0: https://katagoarchive.org/g170/LICENSE.txt

**Provenance limit:** the WebAssembly file was compiled by a third party, not by KataGo's authors or by this project, and we have not rebuilt it from source. The network's name was read from the file itself, but its hash has not been compared with an official copy. Hashes are checked at build time and again on the device. The engine runs in a worker with network functions removed.
