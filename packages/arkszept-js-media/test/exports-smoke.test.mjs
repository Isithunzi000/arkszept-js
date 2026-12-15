// exports-smoke.test.mjs - the media package public surface must stay stable.
import test from "node:test";
import assert from "node:assert/strict";

import * as audio from "../src/arkszept_audio.js";
import * as worklet from "../src/arkszept_audio_worklet.js";
import * as codec2 from "../src/arkszept_codec2.js";
import * as opus from "../src/arkszept_opus.js";
import * as avifEnc from "../src/avif_enc.js";
import * as avifWasm from "../src/avif_wasm.js";
import * as vosWasm from "../src/vos_wasm.js";

test("exports: media modules expose the public API", () => {
  const EXPECT = {
    audio: ["createWebVosAdapter"],
    worklet: ["ARKSZEPT_AUDIO_WORKLET_SOURCE"],
    codec2: ["default"],
    opus: ["default"],
    avifEnc: ["default"],
    avifWasm: ["AVIF_WASM_B64"],
    vosWasm: ["CODEC2_WASM_B64", "OPUS_WASM_B64"],
  };
  const modules = { audio, worklet, codec2, opus, avifEnc, avifWasm, vosWasm };
  for (const [name, expected] of Object.entries(EXPECT)) {
    for (const key of expected) {
      assert.ok(key in modules[name], `${name}.${key} missing`);
    }
  }
});

test("exports: synced core modules are present inside the package", async () => {
  const webm = await import("../src/webm.js");
  const vos = await import("../src/vos.js");
  const { arkadiaProfile } = await import("../src/profile.js");
  for (const key of ["muxOpusWebM", "demuxOpusWebM", "packOpusDiet", "unpackOpusDiet", "writeVint"]) {
    assert.ok(key in webm, `webm.${key} missing`);
  }
  for (const key of ["downmixToMono", "resampleTo8k", "resampleTo48k", "trimSilence", "pickCodec"]) {
    assert.ok(key in vos, `vos.${key} missing`);
  }
  assert.ok(Object.isFrozen(arkadiaProfile));
  assert.ok("audio" in arkadiaProfile, "arkadiaProfile.audio missing");
});
