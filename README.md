# arkszept-js

**arkszept-js** is the protocol core of ArkSzept — end-to-end encrypted
messaging for MUD games — packaged as a universal JavaScript library.
It carries the complete wire protocol (X25519 key agreement, AES-GCM message
encryption, framed base32 transport, contact pairing, timed messages,
reactions, delete/wipe control frames, image and voice budgets) with zero
dependencies, as pure ESM for Node.js >= 18 and modern browsers.

The package is host-agnostic: it ships with a ready-made profile for the
MUD Arkadia and adapts to any other game through a host profile (carrier
commands, error patterns, notice strings, per-carrier limits). Frame
constants (marker, alphabet, frame layout) are a fixed interoperability
contract between communicating clients.

Voice encoding runs a four-rung Opus ladder (24k, 12k, 8k, 6k bit/s) with a
per-source application mode: microphone recordings use the full ladder in
VOIP mode, audio files encode only at the 24k/12k rungs in AUDIO mode, and
overlong files are cut to the 12k-rung budget floor instead of being
rejected.

## Packages

| Package | Contents |
|---|---|
| [`arkszept-js`](packages/arkszept-js/README.md) | Protocol core: wire format, crypto, contact machines, image/voice budgeting, storage adapters. Full API table, `ASK_*` error codes, usage examples. |
| [`arkszept-js-media`](packages/arkszept-js-media/README.md) | Browser media codecs: Opus and Codec2 voice, AVIF images, embedded WASM, Web Audio adapter. |

## Repository layout

This repository is an npm workspaces monorepo. `IMPORT-MANIFEST.json` pins
every module to its origin commit in
[Isithunzi000/arkadia-dargoth-arkszept](https://github.com/Isithunzi000/arkadia-dargoth-arkszept)
with per-file sha256; `tests/import-manifest.test.mjs` fails closed on any
provenance drift.

## Status

Both packages are implemented and fully tested:

- `packages/arkszept-js` — protocol core (see its README for the API and the
  `ASK_*` error-code table).
- `packages/arkszept-js-media` — media codecs and the audio adapter.

Publication to npm (`arkszept-js`, `arkszept-js-media`, MIT) happens only on
explicit owner approval.

## License

MIT (see [LICENSE](LICENSE)). Third-party WASM binaries bundled in
`arkszept-js-media` remain under their own licenses, listed in
THIRD-PARTY-NOTICES.md.
