// npm-entry.test.mjs - the npm-installed layout: each package packs into a
// tarball, extracts into a bare node_modules/ and the DOCUMENTED import
// styles resolve: bare package name (README examples) and deep src/ paths.
// RED 2026-12-18: packages ship no entry point (no main/exports, no
// src/index.js), so every bare import below fails on the published layout.
import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const PACKAGES = {
    "arkszept-js": ["Session2", "ContactMachine2", "EntropyPool2", "EchoTracker",
        "SendErrorTracker", "Reassembler", "TtlSet", "noticeIncoming", "whisperCommand",
        "telepathyCommand", "base32Encode", "base32Decode", "armorPayload",
        "parseFrame2", "makeKeygen2", "setDefaultCrypt", "arkadiaProfile",
        "createStorageAdapter", "createLocalStorageAdapter", "createCharacterContext",
        "EMOJI_SECTIONS", "muxOpusWebM", "demuxOpusWebM", "trimSilence", "pickCodec",
        "VOICE_OPUS_RUNGS", "VOICE_OPUS_FILE_RUNGS"],
    "arkszept-js-media": ["createWebVosAdapter", "createArkszeptCodec2",
        "createArkszeptOpus", "createAvifEnc", "arkadiaProfile",
        "ARKSZEPT_AUDIO_WORKLET_SOURCE", "CODEC2_WASM_B64", "OPUS_WASM_B64",
        "AVIF_WASM_B64", "muxOpusWebM", "Session2"],
};

const ROOT = new URL("..", import.meta.url).pathname;

function installPacked(name) {
    const dir = mkdtempSync(path.join(tmpdir(), `npm-entry-${name}-`));
    mkdirSync(path.join(dir, "node_modules"), { recursive: true });
    const out = execFileSync("npm", ["pack", "--json", "--pack-destination", dir],
        { cwd: path.join(ROOT, "packages", name), encoding: "utf8" });
    const tarball = JSON.parse(out)[0].filename;
    execFileSync("tar", ["xzf", path.join(dir, tarball), "-C", dir]);
    // npm pack wraps everything under package/; node_modules layout wants
    // the package directory itself at node_modules/<name>.
    execFileSync("mv", [path.join(dir, "package"), path.join(dir, "node_modules", name)]);
    return dir;
}

function importIn(dir, specifier) {
    const script = `import(${JSON.stringify(specifier)}).then(m => {` +
        `console.log(JSON.stringify(Object.keys(m).sort()));})`;
    const out = execFileSync(process.execPath, ["--input-type=module", "-e", script],
        { cwd: dir, encoding: "utf8", maxBuffer: 16 * 1024 * 1024 });
    return JSON.parse(out.trim().split("\n").pop());
}

test("npm layout: bare package imports resolve and expose the documented API", () => {
    const dirs = [];
    try {
        for (const [name, expected] of Object.entries(PACKAGES)) {
            const dir = installPacked(name);
            dirs.push(dir);
            const keys = importIn(dir, name);
            for (const key of expected) {
                assert.ok(keys.includes(key), `${name}: ${key} missing from package entry`);
            }
        }
    } finally {
        for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
    }
});

test("npm layout: documented deep src/ imports stay resolvable", () => {
    const dirs = [];
    try {
        const dir = installPacked("arkszept-js-media");
        dirs.push(dir);
        const profile = importIn(dir, "arkszept-js-media/src/profile.js");
        assert.ok(profile.includes("arkadiaProfile"), "deep src/profile.js import broken");
        const opus = importIn(dir, "arkszept-js-media/src/arkszept_opus.js");
        assert.ok(opus.includes("default"), "deep src/arkszept_opus.js import broken");
    } finally {
        for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
    }
});
