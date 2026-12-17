// exports-smoke.test.mjs - the package entry surface: every core module
// imports cleanly in a bare Node process and exposes the public API.
import test from "node:test";
import assert from "node:assert/strict";

import * as wire from "../src/wire.js";
import * as ios from "../src/ios.js";
import * as iosState from "../src/ios_state.js";
import * as webm from "../src/webm.js";
import * as vos from "../src/vos.js";
import * as emoji from "../src/emoji.js";
import * as storage from "../src/storage.js";
import * as characterContext from "../src/character_context.js";
import { arkadiaProfile } from "../src/profile.js";

const EXPECT = {
    wire: ["ALPHA", "Reassembler", "EchoTracker", "SendErrorTracker", "TtlSet",
        "Session2", "ContactMachine2", "EntropyPool2", "base32Encode", "base32Decode", "armorPayload", "estimateMsgLines", "parseFrame2",
        "deriveSessionKeys2", "ratchetForward", "sasFromFp8", "noticeIncoming",
        "noticeEcho", "noticeTelepathy", "noticeTelepathyEcho", "noticeTelepathyInvalid",
        "whisperCommand", "telepathyCommand", "makeKeygen2",
        "setDefaultCrypt", "createWebCryptoCrypt", "voiceBudgetBytes"],
    ios: ["imageBudgetBytes", "imageInnerBytes", "imageWireLines",
        "IMAGE_MAX_DIM", "IMAGE_MAX_LINES", "cooldownRemaining"],
    iosState: ["createIosPreviewState", "imagePreviewLabel", "IMG_STATE_EMPTY",
        "IMG_STATE_READY", "IMG_NOTE_PROCESSING", "IMG_ERR_WITH_PREV"],
    webm: ["muxOpusWebM", "demuxOpusWebM", "packOpusDiet", "unpackOpusDiet", "writeVint"],
    vos: ["trimSilence", "pickCodec", "planMulticastVariants",
        "voiceTierLines", "resampleTo8k", "resampleTo48k", "VOICE_HARD_STOP_MS",
        "VOICE_OPUS_RUNGS", "voiceLadderCaps", "voiceCapMs",
        "rungChain", "voiceOpusFloorCapMs", "voiceFileCapMs",
        "VOICE_OPUS_FILE_RUNGS", "VOICE_C2_RUNGS"],
    emoji: ["EMOJI_SECTIONS", "EMOJI_ALL"],
    storage: ["createStorageAdapter", "createLocalStorageAdapter"],
    characterContext: ["createCharacterContext"],
};

test("exports: all core modules expose the public API", () => {
    const modules = { wire, ios, iosState, webm, vos, emoji, storage, characterContext };
    for (const [name, expected] of Object.entries(EXPECT)) {
        for (const key of expected) {
            assert.ok(key in modules[name], `${name}.${key} missing`);
        }
    }
});

test("exports: arkadiaProfile is frozen and exposes host sections", () => {
    assert.ok(Object.isFrozen(arkadiaProfile));
    assert.ok(Object.isFrozen(arkadiaProfile.carriers));
    for (const section of ["carriers", "commandWhisper", "commandTelepathy",
        "notices", "image", "voice"]) {
        assert.ok(section in arkadiaProfile, `arkadiaProfile.${section} missing`);
    }
});

test("exports: protocol constants are stable", () => {
    assert.equal(wire.ALPHA, "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567");
    assert.equal(wire.MARKER2, "123ABD");
});
