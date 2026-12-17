// ---------------------------------------------------------------------------
// Lancuch bezpieczenstwa enkodera (biblioteka 1.2.0): rungChain zwraca
// rungi od best-fit w dol do floor — enkodowanie probuje po kolei, pierwszy
// sukces wygrywa. Floor: mikrofon = C2 2400 (codec 1), plik = C2 3200
// (codec 0). 1300 wypadlo z nadawczej drabinki (odbior zostaje).
// voiceOpusFloorCapMs: cap ostatniego rungu Opus (6k).
// Biblioteka 1.3.0: rung 24k na gorze drabinki; plikowa podloga = 12k —
// voiceFileCapMs = cap rungu 12k, VOICE_OPUS_FILE_RUNGS = [24000, 12000].
// RED udowodniony lokalnie: eksporty rungChain i voiceOpusFloorCapMs
// nie istnieja w bibliotece 1.1.0.
// ---------------------------------------------------------------------------
import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { voiceBudgetBytes } from '../src/wire.js';
import {
    rungChain,
    voiceOpusFloorCapMs,
    voiceFileCapMs,
    VOICE_OPUS_FILE_RUNGS,
    voiceCapMs,
    pickCodec,
    opusDietBytes,
    codec2Bytes,
} from '../src/vos.js';

const B6 = voiceBudgetBytes(6); // 13 980 - szept 1:1
const B3 = voiceBudgetBytes(3); //  6 975 - duo
const B2 = voiceBudgetBytes(2); //  4 640 - trio / telepatia
const B1 = voiceBudgetBytes(1); //  2 305 - multicast 4+

const opus = (bps) => ({ codecId: 6, bps });
const c2 = (codecId) => ({ codecId });

describe("rungChain: kolejnosc od best-fit do floor", () => {
    test("4 s @ 13 980 B, caps 0x21, floor 2400: 24k -> 12k -> 8k -> 6k -> 3200 -> 2400", () => {
        assert.deepEqual(rungChain(B6, 4000, 0x21, 1), [
            opus(24000), opus(12000), opus(8000), opus(6000), c2(0), c2(1),
        ]);
    });

    test("5 s @ 13 980 B, caps 0x21, floor 2400: 12k -> 8k -> 6k -> 3200 -> 2400", () => {
        assert.deepEqual(rungChain(B6, 5000, 0x21, 1), [
            opus(12000), opus(8000), opus(6000), c2(0), c2(1),
        ]);
    });

    test("20 s @ 13 980 B, caps 0x21, floor 2400: best-fit 3200 -> 2400", () => {
        assert.deepEqual(rungChain(B6, 20000, 0x21, 1), [c2(0), c2(1)]);
    });

    test("30 s @ 13 980 B, floor 2400: [3200, 2400] (cap nadawczy 30 000)", () => {
        assert.deepEqual(rungChain(B6, 30000, 0x21, 1), [c2(0), c2(1)]);
    });

    test("floor pliku 3200 ucina na C2 3200: 4 s -> 24k..6k -> 3200", () => {
        assert.deepEqual(rungChain(B6, 4000, 0x21, 0), [
            opus(24000), opus(12000), opus(8000), opus(6000), c2(0),
        ]);
    });

    test("floor pliku 3200 ucina na C2 3200: 5 s -> 12k..6k -> 3200", () => {
        assert.deepEqual(rungChain(B6, 5000, 0x21, 0), [
            opus(12000), opus(8000), opus(6000), c2(0),
        ]);
    });

    test("bez bit5 0x20: lancuch startuje od C2 3200", () => {
        assert.deepEqual(rungChain(B6, 5000, 0x01, 1), [c2(0), c2(1)]);
        assert.deepEqual(rungChain(B6, 5000, 0x01, 0), [c2(0)]);
    });

    test("ponad cap nadawczy -> pusta lista (odmowa, nie lancuch)", () => {
        assert.deepEqual(rungChain(B2, 20000, 0x21, 1), []);
        assert.deepEqual(rungChain(B2, 15461, 0x21, 1), []);
    });

    test("lancuch zaczyna sie od rungu pickCodec (best-fit)", () => {
        // 10 s @ 6975 B: 12k nie miesci (16 002 B), 8k (11 002 B) tez nie,
        // 6k (8 502 B) nie -> best-fit 3200 (8 000 B)
        assert.equal(pickCodec({ budgetBytes: B3, durationMs: 10000, captionLen: 0, peerCaps: 0x21 }), 0);
        assert.deepEqual(rungChain(B3, 10000, 0x21, 1), [c2(0), c2(1)]);
    });

    test("wielkosci nierosnace w dol lancucha (monotonicznosc budzetu)", () => {
        const chain = rungChain(B6, 5000, 0x21, 1);
        const sizes = chain.map((r) =>
            r.codecId === 6 ? opusDietBytes(r.bps, 5000) : codec2Bytes(r.codecId, 5000));
        for (let i = 1; i < sizes.length; i++) {
            assert.ok(sizes[i] <= sizes[i - 1],
                `rung ${i} (${sizes[i]} B) nie moze przekroczyc rungu ${i - 1} (${sizes[i - 1]} B)`);
        }
    });

    test("caption zmniejsza budzet: lancuch liczony od zmniejszonego best-fit", () => {
        // 4640 B - caption 1000 = 3640 B: 5.4 s -> 6k nie miesci (cap 4280)
        // -> best-fit 3200
        assert.deepEqual(rungChain(B2, 5400, 0x21, 1, 1000), [c2(0), c2(1)]);
        assert.deepEqual(rungChain(B2, 5400, 0x21, 0, 1000), [c2(0)]);
    });
});

describe("voiceOpusFloorCapMs: cap pliku = cap rungu Opus 6k", () => {
    test("13 980 B -> 16 440 ms; 6975 B -> 8 200 ms; 4640 B -> 5 440 ms", () => {
        assert.equal(voiceOpusFloorCapMs(B6), 16440);
        assert.equal(voiceOpusFloorCapMs(B3), 8200);
        assert.equal(voiceOpusFloorCapMs(B2), 5440);
    });

    test("caption skraca cap pliku", () => {
        // 13 980 - 100 = 13 880: floor(13878/17) = 816 x 20 = 16 320
        assert.equal(voiceOpusFloorCapMs(B6, 100), 16320);
    });

    test("cap pliku < cap nagrania mikrofonu (szept: 16 440 < 30 000)", () => {
        assert.ok(voiceOpusFloorCapMs(B6) < voiceCapMs(B6, "solo"));
    });
});

describe("voiceFileCapMs: cap pliku = cap rungu Opus 12k (podloga plikowa 1.3.0)", () => {
    test("VOICE_OPUS_FILE_RUNGS = [24000, 12000]", () => {
        assert.deepEqual(VOICE_OPUS_FILE_RUNGS, [24000, 12000]);
    });

    test("13 980 B -> 8 720 ms; 6975 B -> 4 340 ms; 4640 B -> 2 880 ms; 2305 B -> 1 420 ms", () => {
        assert.equal(voiceFileCapMs(B6), 8720);
        assert.equal(voiceFileCapMs(B3), 4340);
        assert.equal(voiceFileCapMs(B2), 2880);
        assert.equal(voiceFileCapMs(B1), 1420);
    });

    test("cap pliku (12k) < cap ostatniego rungu (6k): 8 720 < 16 440", () => {
        assert.ok(voiceFileCapMs(B6) < voiceOpusFloorCapMs(B6));
    });

    test("caption skraca cap pliku", () => {
        // 13 980 - 100 = 13 880: floor(13878/32) = 433 x 20 = 8 660
        assert.equal(voiceFileCapMs(B6, 100), 8660);
    });
});
