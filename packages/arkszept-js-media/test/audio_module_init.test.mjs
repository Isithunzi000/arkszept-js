// Module initializer contract: one initializer per codec module, parallel
// calls share a single init, a failed init releases the Promise for retry,
// and close() during init aborts the wait without keeping the stale module.
// The factories are injected through the public loader options, so no source
// rewriting is needed.
import test from "node:test";
import assert from "node:assert/strict";

import { createWebVosAdapter } from "../src/arkszept_audio.js";

function deferred() {
  let resolve, reject;
  const promise = (res, rej) => { resolve = res; reject = rej; };
  return { promise: new Promise(promise), resolve, reject };
}

function fakeCodec2() {
  let pointer = 0;
  return {
    HEAPU8: new Uint8Array(65536),
    _malloc(size) { const result = pointer; pointer += size + 16; return result; },
    _free() {},
    _c2_create() { return {}; },
    _c2_destroy() {},
    _c2_samples_per_frame() { return 160; },
    _c2_bytes_per_frame() { return 8; },
    _c2_encode() {},
    _c2_decode() {},
  };
}

function fakeOpus() {
  let pointer = 0;
  return {
    HEAPU8: new Uint8Array(65536),
    _malloc(size) { const result = pointer; pointer += size + 16; return result; },
    _free() {},
    _vos_enc_create() { return {}; },
    _vos_enc_destroy() {},
    _vos_enc_encode(_enc, _pcm, out) { this.HEAPU8[out] = 0; return 1; },
  };
}

function unusedOpusFactory() {
  throw new Error("unexpected Opus init");
}

function unusedCodec2Factory() {
  throw new Error("unexpected Codec2 init");
}

function createAdapter({ codec2Factory, opusFactory }) {
  return createWebVosAdapter({
    loadCodec2Module: codec2Factory,
    loadOpusModule: opusFactory,
  });
}

async function waitFor(check) {
  for (let i = 0; i < 100; i++) {
    if (check()) return;
    await new Promise((resolve) => setImmediate(resolve));
  }
  throw new Error("expected init phase not reached");
}

function within(promise, ms = 80) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("operation did not settle immediately")), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

test("5.8 Codec2: parallel calls share a single init", async () => {
  const gate = deferred();
  let calls = 0;
  const module = fakeCodec2();
  const a = createAdapter({
    codec2Factory: async () => { calls += 1; await gate.promise; return module; },
    opusFactory: unusedOpusFactory,
  });
  const operations = Array.from({ length: 8 }, () => a.encodeCodec2(new Int16Array(160), 0));
  await waitFor(() => calls > 0);
  gate.resolve();
  const results = await Promise.all(operations);
  assert.equal(calls, 1);
  assert.ok(results.every((bits) => bits.length === 8));
});

test("5.8 Opus: parallel calls share a single init", async () => {
  const gate = deferred();
  let calls = 0;
  const a = createAdapter({
    codec2Factory: unusedCodec2Factory,
    opusFactory: async () => { calls += 1; await gate.promise; return fakeOpus(); },
  });
  const operations = Array.from({ length: 8 }, () => a.encodeOpusWebm(new Int16Array(160), 8000, 6000));
  await waitFor(() => calls > 0);
  gate.resolve();
  const results = await Promise.all(operations);
  assert.equal(calls, 1);
  assert.ok(results.every((webm) => webm.length > 0));
});

test("5.8 Codec2: a failed init settles the Promise and allows retry", async () => {
  let calls = 0;
  const a = createAdapter({
    codec2Factory: async () => {
      calls += 1;
      if (calls === 1) throw new Error("first init failed");
      return fakeCodec2();
    },
    opusFactory: unusedOpusFactory,
  });
  await assert.rejects(a.encodeCodec2(new Int16Array(160), 0), /first init failed/);
  const bits = await a.encodeCodec2(new Int16Array(160), 0);
  assert.equal(bits.length, 8);
  assert.equal(calls, 2);
});

test("5.8 Codec2: close during init aborts the wait and keeps no stale module", async () => {
  const gate = deferred();
  let calls = 0;
  const a = createAdapter({
    codec2Factory: async () => { calls += 1; await gate.promise; return fakeCodec2(); },
    opusFactory: unusedOpusFactory,
  });
  const encoding = a.encodeCodec2(new Int16Array(160), 0);
  await waitFor(() => calls === 1);
  await within(a.close());
  const outcome = await within(encoding).then(() => null, (error) => error);
  gate.resolve();
  await encoding.catch(() => undefined);
  assert.match(String(outcome), /zamkn|przerw|closed|abort/i);

  const bits = await a.encodeCodec2(new Int16Array(160), 0);
  assert.equal(bits.length, 8);
  assert.equal(calls, 2);
});
