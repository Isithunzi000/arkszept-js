// Kontrakt trybu aplikacji enkodera Opus (biblioteka 1.3.1):
//   * encodeOpusWebm(pcm, fromRate, bitrateBps, app) — czwarty parametr
//     trafia do _vos_enc_create jako tryb aplikacji Opusa (0 = VOIP dla
//     toru mikrofonowego, 1 = AUDIO dla toru plikowego). Domyslnie 0,
//     wiec dotychczasowi wywolujacy (mikrofon) nie zmieniaja wywolan.
//   * glue WASM eksportuje _vos_enc_create o arnosci 3 — stare glue
//     2-argumentowe ucinalo tryb i plik zawsze dostawal profil VOIP.
//   * enkod z app=1 daje strumien dekodowalny (realny WASM), a dla
//     sygnalu bogatego w widmie bajty roznia sie od wariantu app=0
//     (CBR deterministyczny — porownanie bajtowe jest stabilne).
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { createWebVosAdapter } from "../src/arkszept_audio.js";
import { demuxOpusWebM } from "../src/webm.js";
import createArkszeptOpus from "../src/arkszept_opus.js";
import { OPUS_WASM_B64 } from "../src/vos_wasm.js";

function sine8k(freqHz, seconds) {
  const n = Math.floor(8000 * seconds);
  const pcm = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    pcm[i] = Math.round(12000 * Math.sin((2 * Math.PI * freqHz * i) / 8000));
  }
  return pcm;
}

// sygnal "bogaty w widmie": suma sinusow o czestotliwosciach niebedacych
// wielokrotnosciami ramki — wymusza inne decyzje psychoakustyczne enkodera
// niz czysty ton (wtedy VOIP i AUDIO daja identyczne bajty)
function rich8k(seconds) {
  const n = Math.floor(8000 * seconds);
  const pcm = new Int16Array(n);
  const partials = [440, 673, 1171, 1753, 2311, 3011];
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (const f of partials) s += Math.sin((2 * Math.PI * f * i) / 8000);
    pcm[i] = Math.round((9000 * s) / partials.length);
  }
  return pcm;
}

function stubOpus(calls) {
  let pointer = 0;
  return {
    HEAPU8: new Uint8Array(1 << 20),
    _malloc(size) { const p = pointer; pointer += size + 16; return p; },
    _free() {},
    _vos_enc_create(...args) { calls.push(args); return 1; },
    _vos_enc_destroy() {},
    _vos_enc_encode(_enc, _pcm, out) { this.HEAPU8[out] = 1; return 60; },
  };
}

describe("encodeOpusWebm: parametr trybu aplikacji", () => {
  test("app=1 z pliku przechodzi do _vos_enc_create jako trzeci argument", async () => {
    const calls = [];
    const vos = createWebVosAdapter({ loadOpusModule: async () => stubOpus(calls) });
    await vos.encodeOpusWebm(sine8k(440, 0.1), 8000, 24000, 1);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], [24000, 0, 1], "create(bitrate, vbr, app)");
  });

  test("wywolanie bez czwartego argumentu = VOIP (app 0), zgodnosc wsteczna", async () => {
    const calls = [];
    const vos = createWebVosAdapter({ loadOpusModule: async () => stubOpus(calls) });
    await vos.encodeOpusWebm(sine8k(440, 0.1), 8000, 24000);
    assert.equal(calls.length, 1);
    assert.deepEqual(calls[0], [24000, 0, 0], "domyslnie VOIP");
  });

  test("wywolanie z trzema argumentami (stary kontrakt) = VOIP (app 0)", async () => {
    const calls = [];
    const vos = createWebVosAdapter({ loadOpusModule: async () => stubOpus(calls) });
    await vos.encodeOpusWebm(sine8k(440, 0.1), 8000, 6000);
    assert.deepEqual(calls[0], [6000, 0, 0]);
  });
});

describe("glue WASM: trzyargumentowy vos_enc_create", () => {
  test("_vos_enc_create ma arnosc 3 i enkod app=1 daje dekodowalny strumien", async () => {
    const M = await createArkszeptOpus({ wasmBinary: Buffer.from(OPUS_WASM_B64, "base64") });
    assert.equal(M._vos_enc_create.length, 3, "glue musi przepuszczac app");
    const pcm = sine8k(440, 1);
    // enkod przez adapter na realnym WASM: 1 s @ 8k -> 50 ramek 20 ms
    const calls = [];
    const real = {
      HEAPU8: M.HEAPU8,
      _malloc: M._malloc,
      _free: M._free,
      _vos_enc_create: M._vos_enc_create,
      _vos_enc_encode: M._vos_enc_encode,
      _vos_enc_destroy: M._vos_enc_destroy,
    };
    const vos = createWebVosAdapter({ loadOpusModule: async () => real });
    const webm = await vos.encodeOpusWebm(pcm, 8000, 24000, 1);
    const d = demuxOpusWebM(webm);
    assert.equal(d.packets.length, 50, "1 s = 50 ramek po 20 ms");
    const dec = M._vos_dec_create();
    const pktPtr = M._malloc(4000);
    const outPtr = M._malloc(5760 * 2);
    let samples = 0;
    for (const p of d.packets) {
      M.HEAPU8.set(p, pktPtr);
      const n = M._vos_dec_decode(dec, pktPtr, p.length, outPtr, 5760);
      if (n > 0) samples += n;
    }
    M._vos_dec_destroy(dec);
    M._free(pktPtr);
    M._free(outPtr);
    assert.equal(samples, 48000, "dekod pelnego pasma 48 kHz");
  });

  test("dla sygnalu bogatego app=0 i app=1 daja rozne bajty (CBR deterministyczny)", async () => {
    const M = await createArkszeptOpus({ wasmBinary: Buffer.from(OPUS_WASM_B64, "base64") });
    const mod = {
      HEAPU8: M.HEAPU8,
      _malloc: M._malloc,
      _free: M._free,
      _vos_enc_create: M._vos_enc_create,
      _vos_enc_encode: M._vos_enc_encode,
      _vos_enc_destroy: M._vos_enc_destroy,
    };
    const vos = createWebVosAdapter({ loadOpusModule: async () => mod });
    const pcm = rich8k(1);
    const webmVoip = await vos.encodeOpusWebm(pcm, 8000, 24000, 0);
    const webmAudio = await vos.encodeOpusWebm(pcm, 8000, 24000, 1);
    assert.notDeepEqual(
      Array.from(webmVoip.slice(0, 400)),
      Array.from(webmAudio.slice(0, 400)),
      "tryby aplikacji musza roznicowac enkod",
    );
  });
});
