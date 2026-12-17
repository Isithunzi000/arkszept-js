// readme-audit.test.mjs - documentation is a contract: the README tables must
// account for EVERY export of each module (no phantom names, no drift), the
// ASK_* error-code table must equal the codes thrown by the source, and the
// stated test counts must match reality. Bump the pins together with the
// README when tests are added.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (rel) => readFileSync(path.join(ROOT, rel), "utf8");

function moduleExports(dir) {
    const out = {};
    for (const name of readdirSync(path.join(ROOT, dir))) {
        if (!name.endsWith(".js") || name === "index.js") continue;
        const src = read(path.join(dir, name));
        const names = new Set();
        for (const m of src.matchAll(/^export\s+(?:async\s+)?(?:function|class|const|let|var)\s+([A-Za-z0-9_]+)/gm)) {
            names.add(m[1]);
        }
        for (const m of src.matchAll(/^export\s*\{([^}]*)\}/gm)) {
            for (const part of m[1].split(",")) {
                const n = part.trim().split(" as ").pop().trim();
                if (n) names.add(n);
            }
        }
        // no ^ anchor: emscripten default exports sit mid-line ("}export default X;")
        for (const m of src.matchAll(/export\s+default\s+([A-Za-z0-9_$]+)/gm)) {
            names.add("default:" + m[1]);
        }
        out[name] = names;
    }
    return out;
}

function readmeTable(readme) {
    // "| `mod.js` | `A`, `B` |" — a module may span several grouped rows.
    const rows = {};
    for (const m of readme.matchAll(/\|\s*`(\w+\.js)`[^|]*\|\s*([^|]+)\|/g)) {
        const names = (m[2].match(/`[A-Za-z0-9_]+`/g) || []).map((s) => s.slice(1, -1));
        (rows[m[1]] ||= []).push(...names);
    }
    return rows;
}

const coreReadme = read("packages/arkszept-js/README.md");
const mediaReadme = read("packages/arkszept-js-media/README.md");

test("readme: core module tables account for every export", () => {
    const exportsByModule = moduleExports("packages/arkszept-js/src");
    const table = readmeTable(coreReadme);
    for (const [mod, actual] of Object.entries(exportsByModule)) {
        const documented = new Set(table[mod] || []);
        const missing = [...actual].filter((n) => !documented.has(n)).sort();
        const phantom = [...documented].filter((n) => !actual.has(n)).sort();
        assert.deepEqual(missing, [], `${mod}: exports missing from README table`);
        assert.deepEqual(phantom, [], `${mod}: README names that do not exist`);
    }
    const tabled = new Set(Object.values(table).flat());
    for (const mod of Object.keys(table)) {
        assert.ok(exportsByModule[mod], `README table references unknown module ${mod}`);
    }
    assert.ok(tabled.size > 0, "README table parsed empty");
});

test("readme: ASK_* error-code table equals the codes thrown by the source", () => {
    const thrown = new Set();
    for (const name of readdirSync(path.join(ROOT, "packages/arkszept-js/src"))) {
        if (!name.endsWith(".js")) continue;
        for (const m of read(path.join("packages/arkszept-js/src", name)).matchAll(/ASK_[A-Z0-9_]+/g)) {
            thrown.add(m[0]);
        }
    }
    const documented = new Set([...coreReadme.matchAll(/`(ASK_[A-Z0-9_]+)`/g)].map((m) => m[1]));
    const missing = [...thrown].filter((c) => !documented.has(c)).sort();
    const phantom = [...documented].filter((c) => !thrown.has(c)).sort();
    assert.deepEqual(missing, [], "codes thrown but not documented");
    assert.deepEqual(phantom, [], "documented codes that are never thrown");
});

const MEDIA_SPECIFIC = {
    "arkszept_audio.js": ["createWebVosAdapter"],
    "arkszept_audio_worklet.js": ["ARKSZEPT_AUDIO_WORKLET_SOURCE"],
    "arkszept_codec2.js": ["default:createArkszeptCodec2"],
    "arkszept_opus.js": ["default:createArkszeptOpus"],
    "avif_enc.js": ["default:Module"],
    "avif_wasm.js": ["AVIF_WASM_B64"],
    "vos_wasm.js": ["CODEC2_WASM_B64", "OPUS_WASM_B64"],
};

// default exports are documented under the entry-point alias, not the
// minified local name (avif_enc.js builds an emscripten module whose
// default is locally called `Module`).
const DOCUMENTED_AS = { "default:Module": "createAvifEnc" };

test("readme: media README documents the full media-specific surface", () => {
    const exportsByModule = moduleExports("packages/arkszept-js-media/src");
    for (const [mod, expected] of Object.entries(MEDIA_SPECIFIC)) {
        assert.deepEqual([...exportsByModule[mod]].sort(), [...expected].sort(),
            `${mod}: MEDIA_SPECIFIC pin out of sync with source`);
        for (const name of expected) {
            const plain = DOCUMENTED_AS[name] || name.replace(/^default:/, "");
            assert.ok(mediaReadme.includes(plain),
                `media README: ${plain} (${mod}) not documented`);
        }
    }
});

const PIN_COUNTS = { "packages/arkszept-js/README.md": 325, "packages/arkszept-js-media/README.md": 67 };

test("readme: stated test counts match the pinned reality", () => {
    for (const [rel, expected] of Object.entries(PIN_COUNTS)) {
        const m = read(rel).match(/(\d+)\s+tests/);
        assert.ok(m, `${rel}: no test count line`);
        assert.equal(Number(m[1]), expected,
            `${rel}: README says ${m[1]}, pinned reality is ${expected} — bump both`);
    }
});

const NPM_PKG = (p) => `https://www.npmjs.com/package/${p}`;

test("readme: packages cross-link each other via absolute npm URLs", () => {
    assert.ok(coreReadme.includes(NPM_PKG("arkszept-js-media")),
        "core README must link the media package via its absolute npm URL");
    assert.ok(mediaReadme.includes(NPM_PKG("arkszept-js")),
        "media README must link the core package via its absolute npm URL");
    assert.ok(!/\]\(\.\.\/arkszept-js\//.test(mediaReadme),
        "media README: relative cross-link breaks once rendered on npm");
});
