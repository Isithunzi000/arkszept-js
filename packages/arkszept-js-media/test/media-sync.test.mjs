// media-sync.test.mjs - the media package ships byte-identical copies of the
// core modules it builds on (webm, vos, profile). When core changes, run
// scripts/sync-media-core.mjs; this guard fails closed on drift.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const MEDIA_SRC = join(HERE, "..", "src");
const CORE_SRC = join(HERE, "..", "..", "arkszept-js", "src");

for (const file of ["webm.js", "vos.js", "profile.js", "wire.js"]) {
  test(`sync: media copy of ${file} equals the core source`, () => {
    const media = readFileSync(join(MEDIA_SRC, file), "utf8");
    const core = readFileSync(join(CORE_SRC, file), "utf8");
    assert.equal(media, core, `${file} diverged - run scripts/sync-media-core.mjs`);
  });
}
