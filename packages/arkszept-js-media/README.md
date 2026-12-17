# arkszept-js-media

**arkszept-js-media** is the media companion of
[arkszept-js](https://www.npmjs.com/package/arkszept-js) — the browser codecs and the audio
adapter of the ArkSzept protocol: Opus and Codec2 voice (embedded WASM), AVIF
image encoding, and a recording/playback adapter built on the Web Audio API.

The package is self-contained: the core modules it builds on (`webm.js`,
`vos.js`, `wire.js`, `profile.js`) ship inside the package, so relative
imports work both on npm and in flat vendored layouts.

- **Voice codecs**: Codec2 (ids 0-3) and an Opus four-rung ladder
  (24k/12k/8k/6k bit/s) WASM builds with a lazy, injectable loader; the
  ladder takes a per-source application mode (VOIP for microphone, AUDIO
  for files — file encoding stops at the 12k rung and overlong files are
  cut to that budget floor); encode/decode through the adapter or the raw
  emscripten factories.
- **AVIF**: the stock `@jsquash/avif` encoder build (deterministic output,
  pinned by golden hashes in the test suite).
- **Audio adapter**: `createWebVosAdapter` — worklet-based recording (PCM at
  8 kHz or anti-aliased resample), Codec2 encode/decode, WebM/Opus ladder
  encoding, playback with a Safari WASM fallback, and audio file decoding.
- **Web Audio worklet source** exported as a string for hosts that inject it
  themselves.

Zero runtime dependencies. Pure ESM. Node.js >= 18 (codec modules and file
processing) and modern browsers (the adapter additionally needs the Web Audio
API and `navigator.mediaDevices`).

## Public API by module

The media-specific surface (guard: `tests/readme-audit.test.mjs` at the
repository root). The package also bundles synced copies of the core
modules — `wire.js`, `vos.js`, `webm.js`, `profile.js` — with the identical
API to `arkszept-js`, re-exported from the package entry.

| Module | Exports |
|---|---|
| `arkszept_audio.js` | `createWebVosAdapter` |
| `arkszept_audio_worklet.js` | `ARKSZEPT_AUDIO_WORKLET_SOURCE` |
| `arkszept_codec2.js` | default export — `createArkszeptCodec2` |
| `arkszept_opus.js` | default export — `createArkszeptOpus` |
| `avif_enc.js` | default export — `Module`, re-exported from the entry as `createAvifEnc` |
| `vos_wasm.js` | `CODEC2_WASM_B64`, `OPUS_WASM_B64` |
| `avif_wasm.js` | `AVIF_WASM_B64` |

## Install

```sh
npm install arkszept-js-media
```

The bundled WASM binaries are stored as base64 inside `vos_wasm.js`
(~0.7 MB, Codec2 + Opus) and `avif_wasm.js` (~4.6 MB, AVIF). The blobs keep
their own licenses (Codec2 LGPL, Opus BSD, libaom/libavif BSD) — see
THIRD-PARTY-NOTICES in the origin repository
(Isithunzi000/arkadia-dargoth-arkszept).

## Usage

### Audio adapter (browser)

```js
import { createWebVosAdapter } from "arkszept-js-media";

const audio = createWebVosAdapter();          // Arkadia default profile
await audio.start();                          // mic + worklet graph
// ...user speaks...
const { pcm, sampleRate } = await audio.stop();   // 8 kHz PCM
const bits = await audio.encodeCodec2(pcm, 0);    // Codec2 id 0
await audio.playPcm(pcm, sampleRate);
await audio.close();
```

### Injected codec loaders

Hosts that ship their own codec builds (or tests that need fakes) can inject
the module loaders. The default loaders lazily instantiate the bundled WASM.

```js
const audio = createWebVosAdapter({
  loadCodec2Module: async () => myCodec2Module,
  loadOpusModule:   async () => myOpusModule,
});
```

A loader failure releases the slot: the next call retries the loader. One
initializer per module — parallel calls share a single init.

### Localized session strings

Recording session errors come from the host profile (`profile.audio`) and are
shown to the user verbatim. Override them for a non-Arkadia host:

```js
import { createWebVosAdapter } from "arkszept-js-media";
import { arkadiaProfile } from "arkszept-js-media/src/profile.js";

const profile = {
  ...arkadiaProfile,
  audio: {
    recordingInProgress: "Recording already in progress",
    noActiveRecording:   "No active recording",
    closedOrAborted:     "Recording closed or aborted",
    workletAckTimeout:   "Worklet ACK timeout",
  },
};
const audio = createWebVosAdapter({ profile });
```

### Raw codec factories (Node and browser)

```js
import createArkszeptCodec2 from "arkszept-js-media/src/arkszept_codec2.js";
import createArkszeptOpus from "arkszept-js-media/src/arkszept_opus.js";
import createAvifEnc from "arkszept-js-media/src/avif_enc.js";
import { CODEC2_WASM_B64, OPUS_WASM_B64 } from "arkszept-js-media/src/vos_wasm.js";
import { AVIF_WASM_B64 } from "arkszept-js-media/src/avif_wasm.js";
```

The factories are async emscripten builds: `await createArkszeptCodec2({ wasmBinary })`,
`await createArkszeptOpus({ wasmBinary })`, `await createAvifEnc({ wasmBinary })`,
where `wasmBinary` is a `Uint8Array` decoded from the base64 blobs (see the
adapter source for the exact decoding helper).

## Error codes

Codec-level validation errors thrown by the synced core modules carry stable
`ASK_*` machine codes (see the arkszept-js README for the full table). Adapter
session errors are `Error` instances whose messages come from
`profile.audio`.

## Provenance

Every file is extracted from the ArkSzept reference implementation and pinned
in `IMPORT-MANIFEST.json` at the repository root with per-file sha256 hashes;
the manifest guard fails closed on drift. The synced core copies are guarded
by `tests/media-sync.test.mjs` — after changing core, run
`scripts/sync-media-core.mjs`.

## Tests

```sh
npm test        # 68 tests: adapter lifecycle, WASM goldens, AVIF hashes, sync guard
```

## License

MIT (see [LICENSE](../../LICENSE)). Bundled WASM binaries remain under their
own licenses, listed in THIRD-PARTY-NOTICES in the origin repository.
