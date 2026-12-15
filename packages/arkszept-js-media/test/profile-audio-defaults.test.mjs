// profile-audio-defaults.test.mjs - the audio adapter's session error strings
// come from the host profile. The default (Arkadia) profile must stay
// byte-identical with the source plugin, and a custom profile must override
// every user-facing string.
import test from "node:test";
import assert from "node:assert/strict";

import { createWebVosAdapter } from "../src/arkszept_audio.js";
import { arkadiaProfile } from "../src/profile.js";

test("profile: audio section is frozen and byte-identical with the source plugin", () => {
  assert.ok(Object.isFrozen(arkadiaProfile.audio));
  assert.equal(arkadiaProfile.audio.recordingInProgress, "Nagrywanie juz trwa");
  assert.equal(arkadiaProfile.audio.noActiveRecording, "Brak aktywnego nagrania");
  assert.equal(arkadiaProfile.audio.closedOrAborted, "Nagrywanie zamkniete lub przerwane");
  assert.equal(arkadiaProfile.audio.workletAckTimeout, "AudioWorklet ACK timeout");
});

test("profile: default adapter rejects stop without a session using the profile string", async () => {
  const a = createWebVosAdapter();
  await assert.rejects(a.stop(), /Brak aktywnego nagrania/);
});

test("profile: custom profile overrides the session strings", async () => {
  const profile = {
    ...arkadiaProfile,
    audio: {
      recordingInProgress: "Recording already in progress",
      noActiveRecording:   "No active recording",
      closedOrAborted:     "Recording closed or aborted",
      workletAckTimeout:   "Worklet ACK timeout",
    },
  };
  const a = createWebVosAdapter({ profile });
  await assert.rejects(a.stop(), /No active recording/);
});

test("profile: injected loaders are used instead of the bundled WASM", async () => {
  let c2Calls = 0;
  let opusCalls = 0;
  const a = createWebVosAdapter({
    loadCodec2Module: async () => {
      c2Calls += 1;
      return {
        HEAPU8: new Uint8Array(65536),
        _malloc() { return 0; },
        _free() {},
        _c2_create() { return {}; },
        _c2_destroy() {},
        _c2_samples_per_frame() { return 160; },
        _c2_bytes_per_frame() { return 8; },
        _c2_encode() {},
        _c2_decode() {},
      };
    },
    loadOpusModule: async () => {
      opusCalls += 1;
      throw new Error("opus must not load in this test");
    },
  });
  const bits = await a.encodeCodec2(new Int16Array(160), 0);
  assert.equal(bits.length, 8);
  assert.equal(c2Calls, 1);
  assert.equal(opusCalls, 0);
});
