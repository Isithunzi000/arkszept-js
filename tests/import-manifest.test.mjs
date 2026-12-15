// import-manifest.test.mjs — provenance gate for modules imported into this
// library from Isithunzi000/arkadia-dargoth-arkszept (ArkSzept plugin, Dargoth).
//
// The plugin repository is the origin of the protocol core. IMPORT-MANIFEST.json
// records the pinned source commit and the sha256 of every imported file.
// This guard verifies, deterministically and fail-closed:
//
//   1. manifest structure (schema version, source pin, per-file entries),
//   2. the file set is exactly the expected 15 (8 core + 7 media) — no drift,
//   3. every recorded sha256 matches the actual file content at the pinned
//      source commit (fetched from codeload; requires network: CI + local dev),
//   4. once a file exists under packages/<name>/src/, its content must equal
//      the manifest hash (import fidelity gate, active from F1 onward).
//
// Exit codes: 0 ok / non-zero mismatch. Fails closed on any drift.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = join(fileURLToPath(import.meta.url), "..", "..");
const MANIFEST_PATH = join(ROOT, "IMPORT-MANIFEST.json");

const EXPECTED_CORE = [
  "wire.js", "ios.js", "ios_state.js", "webm.js", "vos.js",
  "emoji.js", "storage.js", "character_context.js",
];
const EXPECTED_MEDIA = [
  "arkszept_audio.js", "arkszept_audio_worklet.js", "vos_wasm.js",
  "avif_wasm.js", "avif_enc.js", "arkszept_opus.js", "arkszept_codec2.js",
];
const EXPECTED_ALL = [...EXPECTED_CORE, ...EXPECTED_MEDIA];
const HEX64 = /^[0-9a-f]{64}$/;

const sha256 = (s) => createHash("sha256").update(s, "utf8").digest("hex");

function readManifest() {
  assert.ok(existsSync(MANIFEST_PATH), "IMPORT-MANIFEST.json is missing");
  return JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
}

// Fetch one file from the pinned source tarball via streaming tar (curl | tar -O).
// Depends on curl + tar (present on ubuntu runners and in the dev sandbox).
function sourceFileAtPin(tarball, innerPrefix, file) {
  return execSync(
    `curl -sL --http1.1 --retry 3 "${tarball}" | tar -xz -O "${innerPrefix}/${file}"`,
    { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }
  );
}

test("manifest: structure and source pin are valid", () => {
  const m = readManifest();
  assert.equal(m.schemaVersion, 2);
  assert.equal(typeof m.source.repo, "string");
  assert.match(m.source.sha, /^[0-9a-f]{40}$/);
  assert.equal(typeof m.source.tarball, "string");
  assert.equal(typeof m.files, "object");
});

test("manifest: file set is exactly the expected 15 (8 core + 7 media)", () => {
  const m = readManifest();
  assert.deepEqual(Object.keys(m.files).sort(), [...EXPECTED_ALL].sort());
  for (const f of EXPECTED_CORE) assert.equal(m.files[f].package, "arkszept-js");
  for (const f of EXPECTED_MEDIA) assert.equal(m.files[f].package, "arkszept-js-media");
});

test("manifest: every sha256 has the expected format", () => {
  const m = readManifest();
  for (const [file, entry] of Object.entries(m.files)) {
    assert.match(entry.sha256, HEX64, `bad sha256 for ${file}`);
  }
});

test("provenance: hashes match the pinned source commit (network)", { timeout: 300000 }, () => {
  const m = readManifest();
  // codeload tarballs unpack into <repo>-<sha>/
  const prefix = `${m.source.repo.split("/")[1]}-${m.source.sha}`;
  const failures = [];
  for (const [file, entry] of Object.entries(m.files)) {
    let content;
    try {
      content = sourceFileAtPin(m.source.tarball, prefix, file);
    } catch {
      failures.push(`${file}: fetch failed`);
      continue;
    }
    const actual = sha256(content);
    if (actual !== entry.sourceSha256) failures.push(`${file}: sourceSha256 mismatch`);
  }
  assert.deepEqual(failures, []);
});

test("import fidelity: files already present under packages/ must match the manifest", () => {
  const m = readManifest();
  for (const [file, entry] of Object.entries(m.files)) {
    const copy = join(ROOT, "packages", entry.package, "src", file);
    if (!existsSync(copy)) continue; // not imported yet (F0 state) — gate activates per file
    const actual = sha256(readFileSync(copy, "utf8"));
    assert.equal(actual, entry.sha256, `${file}: local copy diverged from manifest`);
  }
});
