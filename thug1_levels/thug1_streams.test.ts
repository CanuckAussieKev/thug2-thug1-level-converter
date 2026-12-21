// NOT ORIGINAL (round T1VOICE) - thug1_streams.ts: THUG1's streams packed whole (names THUG2 shares too) with their
// lip sync (fam) files beside them.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { famReadable, writeStreams } from "./thug1_streams.ts";

function u32s(...values: number[]): Buffer {
    const b = Buffer.alloc(4 * values.length);
    values.forEach((v, k) => {
        b.writeUInt32LE(v >>> 0, 4 * k);
    });
    return b;
}
function bink(n: number): Buffer {
    return Buffer.concat([Buffer.from("BIKi", "latin1"), Buffer.alloc(n)]);
}
// A compressed partial animation's header (THUG1's fams: version 1, flags 0x06880000, a duration, 55 bones).
function fam(): Buffer {
    return Buffer.concat([u32s(1, 0x06880000, 0x40966667, 55), Buffer.alloc(32)]);
}

test("famReadable: THUG2's animation form - version 1, compressed or float keys", () => {
    assert.equal(famReadable(fam()), true);
    assert.equal(famReadable(u32s(2, 0x06880000, 0, 55)), false);
    assert.equal(famReadable(u32s(1, 0x00080000, 0, 55)), false);
    assert.equal(famReadable(Buffer.alloc(8)), false);
});

test("writeStreams: every stream (THUG2's names too) and the fams beside them as <checksum>.fam.xbx", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "t1voice-"));
    try {
        const thug1 = path.join(root, "thug1", "Data");
        const thug2 = path.join(root, "thug2");
        const out = path.join(root, "out");
        // THUG1: streams 0x10 and 0x20; THUG2 has 0x20 too.
        const a = bink(3);
        const b = bink(5);
        fs.mkdirSync(path.join(thug1, "streams", "pcm"), { recursive: true });
        fs.writeFileSync(path.join(thug1, "streams", "pcm", "pcm.wad"), Buffer.concat([a, b]));
        fs.writeFileSync(
            path.join(thug1, "streams", "pcm", "pcm.dat"),
            u32s(2, 0x10, 0, a.length, 0x20, a.length, b.length),
        );
        fs.mkdirSync(path.join(thug2, "Data", "streams", "pcm"), { recursive: true });
        fs.writeFileSync(path.join(thug2, "Data", "streams", "pcm", "pcm.dat"), u32s(1, 0x20, 0, 4));
        // fams: 0x20's, one of no stream, one that isn't an animation
        fs.mkdirSync(path.join(thug1, "fam"), { recursive: true });
        fs.writeFileSync(path.join(thug1, "fam", "00000020.fam"), fam());
        fs.writeFileSync(path.join(thug1, "fam", "000000AB.fam"), fam());
        fs.writeFileSync(path.join(thug1, "fam", "00000030.fam"), Buffer.alloc(4));

        const report = writeStreams(thug1, thug2, out);
        const index = fs.readFileSync(path.join(out, "streams", "thug1", "pcm.dat"));
        assert.equal(index.readUInt32LE(0), 2);
        assert.deepEqual([index.readUInt32LE(4), index.readUInt32LE(16)], [0x10, 0x20]);
        assert.match(report[0]!, /2 of THUG1's 2 .*1 of their names THUG2's too/);
        const fams = fs.readdirSync(path.join(out, "streams", "thug1", "fam")).sort();
        assert.deepEqual(fams, ["00000020.fam.xbx", "000000ab.fam.xbx"]);
        assert.deepEqual(fs.readFileSync(path.join(out, "streams", "thug1", "fam", "00000020.fam.xbx")), fam());
        assert.match(report[1]!, /2 of THUG1's fam files.*1 name no stream.*1 not animations/);
    } finally {
        fs.rmSync(root, { recursive: true, force: true });
    }
});
