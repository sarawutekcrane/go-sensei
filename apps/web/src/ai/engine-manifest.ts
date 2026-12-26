/** The KataGo pack. Hashes were computed from the pinned npm package; see THIRD_PARTY_NOTICES.md. */
export const KATAGO = {
  name: 'KataGo',
  version: '1.15.3 (WebAssembly)',
  model: 'g170-b10c128-s1141046784-d204142634',
  files: [
    { id: 'wasm', source: 'katago.wasm', path: 'engine/katago-1.15.3.wasm', bytes: 1131959, sha256: 'dc92b0dc36bbeb53ee68131811a6a07cecb59e4144d1dc51603190234900dfab' },
    { id: 'model', source: 'go-net.data', path: 'engine/g170-b10c128-s1141046784-d204142634.bin.gz.data', bytes: 11138361, sha256: '1a8e05a4ea3fca20dab79410cbb566c760767fcdd2fa0b701cfe259a84cc8b04' },
  ],
} as const;

export const KATAGO_BYTES = KATAGO.files.reduce((n, f) => n + f.bytes, 0);
