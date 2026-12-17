// ---------------------------------------------------------------------------
// Drabinka best-fit (biblioteka 1.2.0): capy rungow liczone z budzetu
// (Opus CBR 12k/8k/6k + Codec2 3200/2400; 1300 odbior-only od 1.2.0), cap nagrania =
// min(stop trybu, cap najgorszego rungu). RED udowodniony lokalnie:
// eksporty VOICE_OPUS_RUNGS, voiceLadderCaps, voiceCapMs nie istnieja.
// Arytmetyka CBR: ramka 20 ms = bitrate/400 bajtow; kontener Opus
// = 2 B naglowek + 2 B/pakiet (patrz tests/vos-diet.test.mjs).
// ---------------------------------------------------------------------------
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { voiceBudgetBytes } from '../src/wire.js';
import {
    VOICE_OPUS_RUNGS,
    VOICE_HARD_STOP_MS,
    VOICE_HARD_STOP_SOLO_MS,
    voiceLadderCaps,
    voiceCapMs,
    opusDietBytes,
    cutVoiceCap,
    resampleTo8k,
} from '../src/vos.js';

describe("ladder-cap: capy rungow per budzet", () => {
    test("stale: rungi Opus 12k/8k/6k", () => {
        assert.deepEqual(VOICE_OPUS_RUNGS, [24000, 12000, 8000, 6000]);
    });
    test("13 980 B: rungi Opus 4500/8720/12700/16440 ms (kazdy rung w budzecie)", () => {
        const caps = voiceLadderCaps(voiceBudgetBytes(6));
        assert.equal(caps.opus[0].capMs, 4500);
        assert.equal(caps.opus[1].capMs, 8720);
        assert.equal(caps.opus[2].capMs, 12700);
        assert.equal(caps.opus[3].capMs, 16440);
        // 225 ramek x (60 B ramka + 2 B kontener) + 2 B naglowek = 13 952
        assert.equal(opusDietBytes(24000, 4500), 225 * 62 + 2);
        assert.ok(opusDietBytes(24000, 4500) <= voiceBudgetBytes(6));
        // 436 ramek x (30 B ramka + 2 B kontener) + 2 B naglowek = 13 954
        assert.equal(opusDietBytes(12000, 8720), 436 * 32 + 2);
        assert.ok(opusDietBytes(12000, 8720) <= voiceBudgetBytes(6));
    });
    test("4640 B: capy C2 11 600/15 460; worst rung 15 460", () => {
        const caps = voiceLadderCaps(voiceBudgetBytes(2));
        assert.equal(caps.c2[0].capMs, 11600);
        assert.equal(caps.c2[1].capMs, 15460);
        assert.equal(caps.worstCapMs, 15460);
    });
    test("voiceCapMs = min(stop trybu, worst rung): solo/szept 30 000, multi 10 000", () => {
        assert.equal(voiceCapMs(voiceBudgetBytes(6), "solo"), VOICE_HARD_STOP_SOLO_MS);
        assert.equal(voiceCapMs(voiceBudgetBytes(3), "multi"), VOICE_HARD_STOP_MS);
        // telepatia (4640 B): worst rung 15 460 < stop 30 000
        assert.equal(voiceCapMs(voiceBudgetBytes(2), "solo"), 15460);
    });
    test("caption skraca cap (100 B => telepatia 15 120 ms)", () => {
        assert.equal(voiceCapMs(voiceBudgetBytes(2), "solo", 100), 15120);
    });
    test("opusDietBytes: niepelne ramki zaokraglane w gore", () => {
        assert.equal(opusDietBytes(12000, 1000), 50 * 32 + 2);
        assert.equal(opusDietBytes(12000, 1), 1 * 32 + 2);
    });
});

describe("cutVoiceCap: jawny capMs (fala 4.0.19)", () => {
    const sr = 8000;
    test("capMs przycina powyzej capu z flaga", () => {
        const long_ = new Int16Array(sr * 12); // 12 s
        const r = cutVoiceCap(long_, sr, "solo", 8720);
        assert.equal(r.cut, true);
        assert.equal(r.pcm.length, Math.round((8720 * sr) / 1000));
    });
    test("capMs: ponizej capu nietkniety", () => {
        const short_ = new Int16Array(sr * 5);
        const r = cutVoiceCap(short_, sr, "solo", 8720);
        assert.equal(r.cut, false);
        assert.equal(r.pcm.length, short_.length);
    });
    test("bez capMs: stary sufit per tryb (multi 10 s)", () => {
        const long_ = new Int16Array(sr * 12);
        const r = cutVoiceCap(long_, sr, "multi");
        assert.equal(r.cut, true);
        assert.equal(r.pcm.length, 10 * sr);
    });
});

describe("resampleTo8k: filtr antyaliasingowy (FIR)", () => {
    // Ton 6 kHz probkowany 16 kHz: decymacja bez filtra odbija go do
    // 2 kHz (Nyquist po decymacji = 4 kHz). FIR ma odbicie stlumic.
    function tone(rate, freq, secs) {
        const n = Math.round(rate * secs);
        const out = new Float32Array(n);
        for (let i = 0; i < n; i++) out[i] = Math.sin((2 * Math.PI * freq * i) / rate);
        return out;
    }
    // Amplituda skladowej freq w sygnale (kwadratura sin/cos).
    function ampAt(x, sr, freq) {
        let s = 0;
        let c = 0;
        for (let i = 0; i < x.length; i++) {
            const ph = (2 * Math.PI * freq * i) / sr;
            s += x[i] * Math.sin(ph);
            c += x[i] * Math.cos(ph);
        }
        return (2 * Math.sqrt(s * s + c * c)) / x.length;
    }
    test("ton 6 kHz @16 kHz: alias 2 kHz stlumiony >= 20 dB wzgledem pasma", () => {
        const alias = ampAt(resampleTo8k(tone(16000, 6000, 0.5), 16000), 8000, 2000);
        const ref = ampAt(resampleTo8k(tone(16000, 2000, 0.5), 16000), 8000, 2000);
        assert.ok(ref > 0.5, "referencja pasmowa zywa");
        const db = 20 * Math.log10(alias / ref);
        assert.ok(db <= -20, `alias ${db.toFixed(1)} dB, oczekiwano <= -20 dB`);
    });
    test("dlugosc wyjscia bez zmian wzgledem toru liniowego", () => {
        const pcm = new Float32Array(16000);
        assert.equal(resampleTo8k(pcm, 16000).length, 8000);
    });
});
