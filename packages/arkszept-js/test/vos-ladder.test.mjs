// ---------------------------------------------------------------------------
// Unified best-fit codec ladder (spec 16.5, library 1.2.0): one ladder for
// every carrier - Opus CBR rungs 12k/8k/6k (peer caps bit5 required) then
// Codec2 3200/2400 (1300 wypadlo z nadawania 1.2.0, odbior zostaje). Best fit by actual duration after silence trim,
// computed analytically (opusDietBytes / codec2Bytes) - no trial encoding.
// Recording cap = min(hard stop of the mode, worst-rung cap for the budget).
// Carrier keeps only protocol rules (telepathy = 2 lines + solo, multicast
// hard stop 10 s, whisper 1:1 = 6 lines + 30 s stop) - it no longer decides
// the codec. Wire format untouched (codec 6 stays the Opus container).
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
    codec2Bytes,
    pickCodec,
    planMulticastVariants,
} from '../src/vos.js';

// budget per carrier tier (voiceBudgetBytes, sec 16.1/16.3)
const B6 = voiceBudgetBytes(6); // 13 980 - whisper 1:1
const B3 = voiceBudgetBytes(3); //  6 975 - multicast 2
const B2 = voiceBudgetBytes(2); //  4 640 - multicast 3 / telepathy
const B1 = voiceBudgetBytes(1); //  2 305 - multicast 4+

describe("ladder: rung table", () => {
    test("VOICE_OPUS_RUNGS = 24000/12000/8000/6000 (best first)", () => {
        assert.deepEqual(VOICE_OPUS_RUNGS, [24000, 12000, 8000, 6000]);
    });

    test("rungs are monotonically wider down the ladder (every budget)", () => {
        for (const budget of [B6, B3, B2, B1]) {
            const caps = voiceLadderCaps(budget);
            const all = [...caps.opus.map((r) => r.capMs), ...caps.c2.map((r) => r.capMs)];
            for (let i = 1; i < all.length; i++) {
                assert.ok(all[i] > all[i - 1],
                    `budget ${budget}: rung ${i} (${all[i]}) must exceed rung ${i - 1} (${all[i - 1]})`);
            }
        }
    });
});

describe("ladder: per-rung caps co do ms (4 budgets)", () => {
    test("13 980 B (szept 1:1): 4500/8720/12700/16440, C2 do sufitu", () => {
        const caps = voiceLadderCaps(B6);
        assert.deepEqual(caps.opus.map((r) => r.capMs), [4500, 8720, 12700, 16440]);
        assert.equal(caps.opus[0].bps, 24000);
        assert.equal(caps.opus[1].bps, 12000);
        assert.equal(caps.opus[2].bps, 8000);
        assert.equal(caps.opus[3].bps, 6000);
        // 3200: floor(13980/8)=1747 x 20 = 34 940; 2400: floor(13980/6)=2330 x 20 = 46 600
        assert.equal(caps.c2[0].codecId, 0);
        assert.equal(caps.c2[0].capMs, 34940);
        assert.equal(caps.c2[1].codecId, 1);
        assert.equal(caps.c2[1].capMs, 46600);
        assert.equal(caps.worstCapMs, Math.floor(B6 / 6) * 20);
    });

    test("6975 B (multicast 2): 2240/4340/6320/8200, C2 3200 17 420 > stop 10 s", () => {
        const caps = voiceLadderCaps(B3);
        assert.deepEqual(caps.opus.map((r) => r.capMs), [2240, 4340, 6320, 8200]);
        assert.deepEqual(caps.c2.map((r) => r.capMs), [17420, 23240]);
    });

    test("4640 B (multicast 3 / telepatia): 1480/2880/4200/5440, C2 11 600/15 460", () => {
        const caps = voiceLadderCaps(B2);
        assert.deepEqual(caps.opus.map((r) => r.capMs), [1480, 2880, 4200, 5440]);
        assert.deepEqual(caps.c2.map((r) => r.capMs), [11600, 15460]);
        assert.equal(caps.worstCapMs, 15460);
    });

    test("2305 B (multicast 4+): 740/1420/2080/2700, C2 5760/7680", () => {
        const caps = voiceLadderCaps(B1);
        assert.deepEqual(caps.opus.map((r) => r.capMs), [740, 1420, 2080, 2700]);
        assert.deepEqual(caps.c2.map((r) => r.capMs), [5760, 7680]);
    });

    test("cap wynika z dokladnie dopasowanej ramki (fit == cap, fit+1 frame odpada)", () => {
        const caps = voiceLadderCaps(B2);
        const worst = caps.c2[1]; // 2400: 15 460 ms = 773 ramki x 6 B = 4638 B
        assert.equal(codec2Bytes(1, worst.capMs), 773 * 6);
        assert.ok(codec2Bytes(1, worst.capMs) <= B2);
        assert.ok(codec2Bytes(1, worst.capMs + 20) > B2, "o jedna ramke za duzo");
        // Opus: 12k cap 2880 = 144 ramki x 32 B + 2 = 4610
        assert.equal(opusDietBytes(12000, 2880), 144 * 32 + 2);
        assert.ok(opusDietBytes(12000, 2880 + 20) > B2);
        // 24k cap 1480 = 74 ramki x 62 B + 2 = 4590
        assert.equal(opusDietBytes(24000, 1480), 74 * 62 + 2);
        assert.ok(opusDietBytes(24000, 1480 + 20) > B2);
    });
});

describe("ladder: voiceCapMs = min(stop trybu, worst rung)", () => {
    test("szept 1:1 (13 980 B): worst rung 79 880 > stop -> 30 000", () => {
        assert.equal(voiceCapMs(B6, "solo"), VOICE_HARD_STOP_SOLO_MS);
        assert.equal(voiceCapMs(B6, "solo"), 30000);
    });

    test("multicast (6975 B): worst rung > stop -> stop 10 000", () => {
        assert.equal(voiceCapMs(B3, "multi"), VOICE_HARD_STOP_MS);
    });

    test("multicast 4+ (2305 B): worst rung 7 680 < stop -> 7 680", () => {
        assert.equal(voiceCapMs(B1, "multi"), 7680);
    });

    test("telepatia (4640 B): worst rung 15 460 < stop 30 000 -> 15 460", () => {
        assert.equal(voiceCapMs(B2, "solo"), 15460);
    });

    test("caption skraca cap telepatii (budzet - caption)", () => {
        // caption 100 B -> budget 4540: floor(4540/6)=756 x 20 = 15 120
        assert.equal(voiceCapMs(B2, "solo", 100), 15120);
    });
});

describe("ladder: pickCodec best-fit analityczny", () => {
    test("rungs Opus wymagaja bit5; bez 0x20 -> Codec2 nawet gdy Opus by zmiescil", () => {
        // 2 s w 13 980 B: Opus 12k = 3202 B miescilby sie, ale bez bit5 -> C2 3200
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 2000, captionLen: 0, peerCaps: 0x21 }), 6);
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 2000, captionLen: 0, peerCaps: 0x01 }), 0);
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 2000, captionLen: 0, peerCaps: 0x09 }), 0);
    });

    test("best-fit po dlugosci: krotkie nagranie zawsze najlepszy rung, id dalej 6", () => {
        // 13 980 B: 4.5 s -> 24k, 8.7 s -> 12k, 12.7 s -> 8k, 16.4 s -> 6k, 20 s -> C2 3200
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 4500, captionLen: 0, peerCaps: 0x21 }), 6);
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 4501, captionLen: 0, peerCaps: 0x21 }), 6);
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 8720, captionLen: 0, peerCaps: 0x21 }), 6);
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 8721, captionLen: 0, peerCaps: 0x21 }), 6);
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 12700, captionLen: 0, peerCaps: 0x21 }), 6);
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 12701, captionLen: 0, peerCaps: 0x21 }), 6);
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 16440, captionLen: 0, peerCaps: 0x21 }), 6);
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 16441, captionLen: 0, peerCaps: 0x21 }), 0);
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 20000, captionLen: 0, peerCaps: 0x21 }), 0);
    });

    test("ponad worst cap -> null (nic nie miesci sie w budzecie)", () => {
        assert.equal(pickCodec({ budgetBytes: B2, durationMs: 15460, captionLen: 0, peerCaps: 0x21 }), 1);
        assert.equal(pickCodec({ budgetBytes: B2, durationMs: 15461, captionLen: 0, peerCaps: 0x21 }), null);
        assert.equal(pickCodec({ budgetBytes: B2, durationMs: 30000, captionLen: 0, peerCaps: 0x21 }), null);
    });

    test("twardy stop solo 30 s: ponad -> null niezaleznie od budzetu", () => {
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 30000, captionLen: 0, peerCaps: 0x21 }), 0);
        assert.equal(pickCodec({ budgetBytes: B6, durationMs: 30001, captionLen: 0, peerCaps: 0x21 }), null);
    });

    test("caption zmniejsza budzet -> nizszy rung", () => {
        // 4640 B, 5.4 s bez caption: 6k (cap 5440); caption 1000 B -> budget 3640:
        // 6k cap floor(3638/17)=214 -> 4280 < 5400 -> spadek na C2 3200 (11 600)
        assert.equal(pickCodec({ budgetBytes: B2, durationMs: 5400, captionLen: 0, peerCaps: 0x21 }), 6);
        assert.equal(pickCodec({ budgetBytes: B2, durationMs: 5400, captionLen: 1000, peerCaps: 0x21 }), 0);
    });

    test("bez budgetBytes = budzet v1.7 (2305) - kompatybilnosc wywolan", () => {
        assert.equal(pickCodec({ durationMs: 2000, captionLen: 0, peerCaps: 0x21 }), 6);
        assert.equal(pickCodec({ durationMs: 10001, captionLen: 0, peerCaps: 0x21 }), null);
        assert.equal(pickCodec({ durationMs: 20000, captionLen: 0, peerCaps: 0x21 }), null);
    });
});

describe("ladder: planMulticastVariants na pickerze drabinki", () => {
    const rec = (name, caps) => ({ name, caps });

    test("rozjazd caps: 0x29 -> Opus (rungs), 0x09 -> Codec2; <=2 wariantow", () => {
        const plan = planMulticastVariants({
            durationMs: 2000, captionLen: 0,
            recipients: [rec("Ala", 0x29), rec("Bolek", 0x09)],
        });
        const byCodec = new Map(plan.variants.map((v) => [v.codecId, v.names]));
        assert.deepEqual(byCodec.get(6), ["Ala"]);
        assert.deepEqual(byCodec.get(0), ["Bolek"]);
        assert.equal(plan.skipped.length, 0);
    });

    test("nadmiar ponad worst cap -> pomijany z powodem budzetu", () => {
        const plan = planMulticastVariants({
            durationMs: 30000, captionLen: 0, // N=3 -> tier 2 linie (4640 B): cap 26 480
            recipients: [rec("Ala", 0x21), rec("Bolek", 0x21), rec("Cel", 0x21)],
        });
        assert.equal(plan.variants.length, 0);
        assert.equal(plan.skipped.length, 3);
        assert.match(plan.skipped[0].reason, /budżecie|budzecie/);
    });

    test("regula 2 wariantow zostaje (decyzja 26)", () => {
        const fakePick = ({ peerCaps }) => (peerCaps & 0x02 ? 6 : peerCaps & 0x04 ? 0 : 2);
        assert.throws(
            () => planMulticastVariants({
                durationMs: 2000, captionLen: 0,
                recipients: [rec("Bob", 0x23), rec("Ewa", 0x25), rec("Cel", 0x21)],
                pickCodecFn: fakePick,
            }),
            /ASK_MULTICAST_VARIANTS/
        );
    });
});
