// sync-media-core.mjs - copy the core modules that arkszept-js-media imports
// into packages/arkszept-js-media/src/ so the media package is self-contained
// (relative "./x.js" imports work both on npm and in vendored flat layouts).
//
// The copies are guarded: tests/media-sync.test.mjs fails when they diverge
// from the core package. Run this script after changing core wire/vos/profile.
import { copyFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const CORE = join(ROOT, "packages", "arkszept-js", "src");
const MEDIA = join(ROOT, "packages", "arkszept-js-media", "src");

for (const file of ["webm.js", "vos.js", "profile.js", "wire.js"]) {
  copyFileSync(join(CORE, file), join(MEDIA, file));
  console.log("synced", file);
}
