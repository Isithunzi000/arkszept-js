# arkszept-js

**arkszept-js** is the universal protocol core of ArkSzept — end-to-end
encrypted messaging for MUD games — packaged as a dependency-free JavaScript
library. The same source powers the ArkSzept plugins for multiple MUD clients;
this package is the single source of truth for the wire protocol.

- **Crypto**: X25519 key agreement, HKDF-SHA256, AES-256-GCM, double ratchet,
  forward secrecy via session epochs.
- **Wire format**: framed base32 transport (`123ABD` marker, versioned frames
  V1/V2, multipart reassembly, per-frame line estimation).
- **Contact pairing**: offer/accept handshake with short authentication
  strings (SAS) and echo verification.
- **Message types**: standard whispers, timed self-destructing messages,
  reactions, delete/wipe control frames, delivery receipts.
- **Rich content budgets**: voice message tiers (line budgets per recipient
  count), image budgets (dimensions, TTL, caption limits).
- **Storage**: adapter interface with a localStorage-backed default for
  browsers and a memory adapter for Node.
- **Host-agnostic**: ships with a ready-made profile for the MUD Arkadia and
  adapts to any other game through a host profile (carrier commands, notice
  strings, echo-dot behavior, per-carrier limits). Frame constants (marker,
  alphabet, frame layout) are a fixed interoperability contract between
  communicating clients and never change with the profile.

Zero dependencies. Pure ESM. Node.js >= 18 and modern browsers.

## Companion package

This package is codec-free by design. For browser voice and image support —
Opus and Codec2 codecs (embedded WASM), AVIF image encoding, WebM mux/demux,
and a recording/playback adapter — use the companion package
[arkszept-js-media](https://www.npmjs.com/package/arkszept-js-media). It is
self-contained (it ships its own copies of the core modules it builds on), so
it works both on npm and in flat vendored layouts.

## Install

```sh
npm install arkszept-js
```

## Usage

### Arkadia (default profile)

```js
import {
    Session2, ContactMachine2, EntropyPool2, EchoTracker,
    noticeIncoming, whisperCommand,
} from "arkszept-js";

const session = new Session2(/* crypto impl, see setDefaultCrypt */);
const plain = session.open(frameBody);   // or null when sealed/rejected
const frame = session.seal(recipientPub, counter, plaintext);
const lines = session.estimateLines(frame);

const echo = new EchoTracker();
// register outgoing frames, then match server echoes:
echo.register(counter, { bearer: "szept" });
const hit = echo.matchEcho(serverLine);
```

### Another MUD (custom host profile)

Every function that renders game text or parses game-specific envelopes takes
an optional `profile` argument; omitting it uses the built-in `arkadiaProfile`.

```js
import { noticeIncoming, arkadiaProfile } from "arkszept-js";

const myProfile = {
    ...arkadiaProfile,
    notices: {
        ...arkadiaProfile.notices,
        incoming: (sender) => `${sender} przesyla Ci szept.`,
    },
};

noticeIncoming("Ala");                    // Arkadia wording
noticeIncoming("Ala", myProfile);         // your game's wording
```

The profile is deep-frozen; spread-copy a section and override what you need.
Profile sections: `carriers` (per-carrier commands, echo-dot flag, limits),
`notices` (incoming/echo/telepathy strings), `image` (preview labels, error
texts, constants), `voice` (skip-reason strings).

## Public API by module

Every export of every module is listed here (guard:
`tests/readme-audit.test.mjs` fails closed on drift). Deep imports
(`arkszept-js/src/wire.js`) stay valid on npm; the bare package import
re-exports all of it via `src/index.js`.

| Module | Exports |
|---|---|
| `wire.js` — constants & frame/inner type tags | `ALPHA`, `CHUNK_SIZE`, `DELETE_MAX_COUNTERS`, `ENTROPY_MIN_EVENTS`, `FRAME_MSG`, `FRAME_PAIR_ACCEPT`, `FRAME_PAIR_OFFER`, `FRAME_PAIR_REJECT`, `FRAME_RESET_NOTIFY`, `HISTORY_CAP`, `IMAGE_CAPTION_MAX_BYTES_WIRE`, `IMAGE_KNOWN_FORMATS`, `IMAGE_MAX_DIM_WIRE`, `INNER2_DELETE`, `INNER2_IMAGE`, `INNER2_REACTION`, `INNER2_TEXT`, `INNER2_TEXT_TIMED`, `INNER2_UNPAIR`, `INNER2_VOICE`, `INNER2_WIPE_HISTORY`, `MACHINE_SNAPSHOT_VERSION`, `MARKER2`, `MAX_PARTS`, `MAX_SEND_COUNTER`, `MAX_SKIP`, `NON_ALPHA_RE`, `REACTION_EMOJIS`, `TIMED_TEXT_MAX_TTL_SEC`, `VOICE_KNOWN_CODECS`, `VOICE_MAX_BODY`, `VOICE_MAX_CAPTION_BYTES`, `VOICE_MAX_DURATION_MS`, `VOICE_TIER_MAX_LINES` |
| `wire.js` — sessions, machines, trackers | `ContactMachine2`, `EchoTracker`, `EntropyPool2`, `Reassembler`, `SendErrorTracker`, `Session2`, `TtlSet`, `bufferKey`, `createWebCryptoCrypt`, `makeKeygen2`, `parseMachineSnapshot2`, `pushCapped`, `setDefaultCrypt` |
| `wire.js` — armor, frames, parsing | `aadFromCounter2`, `armorPayload`, `base32Decode`, `base32Encode`, `compareBytes`, `dec2`, `enc2`, `estimateInnerLines`, `estimateMsgLines`, `matchHeader2`, `msgIdFromCounter`, `normalizeComposerText`, `parseFrame2`, `stripNonAlpha` |
| `wire.js` — crypto primitives | `decryptMsg2`, `deriveSessionKeys2`, `encryptMsg2`, `hkdfExpand2`, `hkdfExtract2`, `nonceFromCounter2`, `ratchetForward`, `sasFromFp8`, `x25519`, `x25519Base` |
| `wire.js` — frame & inner builders | `buildDeleteInner`, `buildImageInner`, `buildMsgFrame`, `buildPairAcceptFrame`, `buildPairOfferFrame`, `buildPairRejectFrame`, `buildReactionInner`, `buildResetNotifyFrame`, `buildTextTimedInner`, `buildUnpairInner`, `buildVoiceInner`, `buildWipeHistoryInner`, `parseImageInner`, `parseVoiceInner` |
| `wire.js` — notices & carrier commands | `noticeEcho`, `noticeIncoming`, `noticeTelepathy`, `noticeTelepathyEcho`, `noticeTelepathyInvalid`, `telepathyCommand`, `voiceBudgetBytes`, `whisperCommand` |
| `ios.js` | `IMAGE_CAPTION_MAX_BYTES`, `IMAGE_FORMAT_AVIF`, `IMAGE_FORMAT_WEBP`, `IMAGE_INPUT_MAX_BYTES`, `IMAGE_MAX_DIM`, `IMAGE_MAX_LINES`, `IMAGE_SOURCE_MAX_DIM`, `IMAGE_SOURCE_MAX_PIXELS`, `IMAGE_SOURCE_MAX_RGBA_BYTES`, `IOS_COOLDOWN_LS_KEY`, `IOS_COOLDOWN_MS`, `IOS_DECODE_TIMEOUT_MS`, `IOS_PRESETS`, `IOS_RUNG_TIMEOUT_MS`, `assertImageWireFit`, `cooldownRemaining`, `imageBudgetBytes`, `imageFits`, `imageInnerBytes`, `imageLines`, `imageWireLines`, `readImageMetadata`, `runIosLadder`, `validateDecodedImage`, `validateImageDimensions`, `validateImageInputBytes`, `validateImageRungGeometry`, `withIosTimeout` |
| `ios_state.js` | `IMG_ERR_NO_PREV`, `IMG_ERR_WITH_PREV`, `IMG_NOTE_GRAY`, `IMG_NOTE_PROCESSING`, `IMG_NOTE_SEND_WAIT`, `IMG_STATE_EMPTY`, `IMG_STATE_PROVISIONAL`, `IMG_STATE_READY`, `createIosPreviewState`, `imagePreviewLabel` |
| `vos.js` | `CODEC_LABELS`, `VOICE_C2_RUNGS`, `VOICE_HARD_STOP_MS`, `VOICE_HARD_STOP_SOLO_MS`, `VOICE_OPUS_FILE_RUNGS`, `VOICE_OPUS_RUNGS`, `VOICE_TIER_LINES`, `codec2Bytes`, `cutVoiceCap`, `downmixToMono`, `opusDietBytes`, `pickCodec`, `planMulticastVariants`, `resampleTo48k`, `resampleTo8k`, `rungChain`, `trimSilence`, `voiceBitstreamComplete`, `voiceCapMs`, `voiceFileCapMs`, `voiceLadderCaps`, `voiceMinimumSamples`, `voiceOpusFloorCapMs`, `voiceTierLines` |
| `webm.js` | `muxOpusWebM`, `demuxOpusWebM`, `packOpusDiet`, `unpackOpusDiet`, `writeVint` |
| `emoji.js` | `EMOJI_SECTIONS`, `EMOJI_ALL` |
| `storage.js` | `createStorageAdapter`, `createLocalStorageAdapter` |
| `character_context.js` | `createCharacterContext` |
| `profile.js` | `arkadiaProfile` |

## Error codes

Every library throw uses a stable machine-readable code. The message format
is `ASK_CODE: human-readable detail`:

```js
try {
    session.seal(pub, counter, body);
} catch (err) {
    const code = err.message.split(":")[0];   // e.g. "ASK_MSG_COUNTER_RANGE"
}
```

Codes are part of the public API: client integrations match on them, so they
never change for a given condition. Numeric limits are kept in the detail
text. The only exception is the X25519 low-order sentinel
(`X25519_ALL_ZERO_ERROR`), whose full message text is itself a protocol
constant that communicating clients match verbatim.

| Code | Condition |
|---|---|
| `ASK_X25519_LEN` | scalar and point must be 32 bytes each |
| `ASK_X25519_SCALAR_LEN` | scalar must be 32 bytes |
| `ASK_CSPRNG_UNAVAILABLE` | no CSPRNG source available |
| `ASK_CSPRNG_LENGTH` | CSPRNG must return exactly 32 bytes |
| `ASK_HKDF_LENGTH` | HKDF length must be 1..8160 (255 blocks) |
| `ASK_SAS_FP8_LEN` | fingerprint must be 8 bytes |
| `ASK_CAPS_BYTE` | capability byte outside 0x00-0x3F |
| `ASK_OFFER_PUB_LEN` | offer public key must be 32 bytes |
| `ASK_ACCEPT_PUB_LEN` | accept public key must be 32 bytes |
| `ASK_ACCEPT_ECHO_LEN` | accept echo must be 8 bytes |
| `ASK_MSG_COUNTER_RANGE` | counter must be an integer 0..2^53-1 |
| `ASK_NONCE_COUNTER_RANGE` | counter must be an integer 0..2^53-1 |
| `ASK_RATCHET_STEPS` | ratchet steps must be a non-negative integer |
| `ASK_ENTROPY_SNAPSHOT` | invalid entropy snapshot |
| `ASK_ARMOR_MSGID_LEN` | message id must have exactly 3 characters |
| `ASK_ARMOR_MSGID_ALPHA` | message id outside the base32 alphabet |
| `ASK_ARMOR_TOO_LONG` | frame too long (over the part limit) |
| `ASK_ESTIMATE_INNER_LEN` | invalid inner length for estimation |
| `ASK_DELETE_EMPTY` | empty counter list |
| `ASK_DELETE_MAX` | at most 64 counters per delete frame |
| `ASK_DELETE_COUNTER_RANGE` | delete counter outside uint32 |
| `ASK_REACTION_EMOJI_ID` | emoji id outside the palette |
| `ASK_REACTION_COUNTER_RANGE` | reaction counter outside uint32 |
| `ASK_REACTION_DIR` | reaction direction outside the range |
| `ASK_TIMED_TTL_RANGE` | timed-message TTL must be 1..3600 |
| `ASK_VOICE_TIER_RANGE` | voice line tier must be 1..6 (V1) |
| `ASK_VOICE_CODEC` | unknown codec id (0-3 Codec2, 6 Opus/diet) |
| `ASK_VOICE_DURATION_RANGE` | voice duration must be 1..30000 ms (V2) |
| `ASK_VOICE_CAPTION_MAX` | voice caption over 100 bytes (sec. 16.2) |
| `ASK_VOICE_BUDGET` | caption + bitstream over the tier budget (V3) |
| `ASK_IMAGE_FORMAT` | image format outside the whitelist (I4) |
| `ASK_IMAGE_DIM` | image dimensions outside 1..1024 (I3) |
| `ASK_IMAGE_TTL_RANGE` | image TTL outside uint32 |
| `ASK_IMAGE_CAPTION_MAX` | image caption over 100 bytes (sec. 15.2) |
| `ASK_IMAGE_EMPTY` | empty image bytes |
| `ASK_IMAGE_BUDGET_LINES` | invalid image line count |
| `ASK_WEBM_VINT_SIZE` | vint size must be > 0 |
| `ASK_WEBM_VINT_WIDTH` | invalid vint width (max 8) |
| `ASK_WEBM_ELEMENT_ID` | invalid EBML element id |
| `ASK_WEBM_MUX_DURATION` | stream over 32767 ms — split into segments |
| `ASK_WEBM_NO_SEGMENT` | missing Segment element |
| `ASK_WEBM_NO_OPUS_TRACK` | missing A_OPUS track |
| `ASK_WEBM_LACING` | lacing unsupported |
| `ASK_DIET_PACKET_COUNT` | diet packets must have 1..65535 elements |
| `ASK_DIET_PACKET_LEN` | a diet packet must be 1..65535 bytes |
| `ASK_MULTICAST_VARIANTS` | more than 2 codec variants (decision 26) |

## Provenance

This package is extracted from the ArkSzept reference implementation.
`IMPORT-MANIFEST.json` at the repository root pins every source file to its
origin commit with per-file sha256 hashes, and the manifest guard test fails
closed on any drift — the library you read here is byte-accountable to its
source.

## Tests

```sh
npm test        # 325 tests: protocol vectors, fuzz, profile defaults, exports
```

## License

MIT (see [LICENSE](../../LICENSE)). See the repository root README for the
full monorepo layout, or the
[arkszept-js-media](https://www.npmjs.com/package/arkszept-js-media) package
page for the companion.
