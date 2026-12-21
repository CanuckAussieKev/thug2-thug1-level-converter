import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import * as cuts from "./thug1_cutscenes.ts";

const PLAYER = checksum("Player");
const SKELETON = checksum("THPS5_human");

function skeletonFile(bones: number): Buffer {
    const b = Buffer.alloc(12 + bones * 4);
    b.writeUInt32LE(2, 0);
    b.writeUInt32LE(bones, 8);
    return b;
}

test("the bundle reads back as it was written (THUG2's layout: assets aligned to 4)", () => {
    const entries = [
        { name: 1, type: cuts.TYPE.cas, data: Buffer.from([1, 2, 3]) },
        { name: 2, type: cuts.TYPE.colours, data: Buffer.from([4, 5, 6, 7, 8]) },
    ];
    const bundle = cuts.writeBundle(entries);
    assert.deepEqual(cuts.readBundle(bundle), entries);
    assert.equal(bundle.readUInt32LE(8 + 16) % 4, 0);
});

test("THUG1's rule marks the objects that keep their skeleton; their skeletons come into the cutscene", () => {
    const objects = cuts.writeObjects(1, [
        { name: 10, model: PLAYER, skeleton: SKELETON, anim: 10, flags: 0x80000000 }, // the stand-in
        { name: 20, model: 20, skeleton: SKELETON, anim: 20, flags: 0 }, // a skin in the bundle
        { name: 30, model: 30, skeleton: SKELETON, anim: 0, flags: 0 }, // a prop: no skin
    ]);
    const bundle = cuts.writeBundle([{ name: 0, type: cuts.TYPE.objects, data: objects }]);
    const r = cuts.convertCutscene(bundle, {
        cut: "Intro_01",
        skeletons: { read: (n) => (n === SKELETON ? skeletonFile(55) : null), text: () => "THPS5_human" },
        qTable: Buffer.alloc(0),
        tTable: Buffer.alloc(0),
    });
    // (no skin for 20 in this bundle: only the stand-in keeps its skeleton)
    const out = cuts.readBundle(r.bundle);
    assert.equal(out[0]!.type, cuts.TYPE.skeleton);
    assert.equal(out[0]!.name, cuts.cutsceneSkeleton("Intro_01", "THPS5_human"));
    const table = cuts.readObjects(out.find((e) => e.type === cuts.TYPE.objects)!.data).objects;
    assert.equal(table[0]!.flags, (0x80000000 | cuts.KEEP_SKELETON_BIT) >>> 0);
    assert.equal(table[0]!.skeleton, cuts.cutsceneSkeleton("Intro_01", "THPS5_human"));
    assert.equal(table[1]!.flags, 0);
    assert.equal(table[2]!.skeleton, SKELETON);
});

test("a cutscene name THUG2 has goes to the THUG1 folder", () => {
    const thug2 = new Set(["test"]);
    assert.equal(cuts.cutscenePath("Test", thug2), "cutscenes\\thug1\\Test.cut");
    assert.equal(cuts.cutscenePath("Intro_01", thug2), "cutscenes\\Intro_01.cut");
});

test("cutsceneStreams (round T1CUT2): THUG1's _male / _female streams go where THUG2's engine asks - _Male1 / _Female1; THUG2's own kept", () => {
    const work = fs.mkdtempSync(path.join(os.tmpdir(), "t1cutstreams"));
    try {
        const thug1 = path.join(work, "thug1");
        const thug2 = path.join(work, "thug2");
        fs.mkdirSync(thug1);
        fs.mkdirSync(thug2);
        const file = (dir: string, name: string): void =>
            fs.writeFileSync(path.join(dir, `${checksum(name).toString(16).padStart(8, "0")}.bik`), name);
        file(thug1, "Intro_01_male");
        file(thug1, "Intro_01_female");
        file(thug1, "Other");
        file(thug2, "Other");
        const r = cuts.cutsceneStreams("Intro_01", thug1, thug2);
        assert.deepEqual(
            r.streams.map((s) => [s.name, s.to]),
            [
                ["Intro_01_Male1", `streams\\music\\${checksum("Intro_01_Male1").toString(16).padStart(8, "0")}.bik`],
                [
                    "Intro_01_Female1",
                    `streams\\music\\${checksum("Intro_01_Female1").toString(16).padStart(8, "0")}.bik`,
                ],
            ],
        );
        assert.deepEqual(cuts.cutsceneStreams("Other", thug1, thug2), { streams: [], clashes: ["Other"] });
    } finally {
        fs.rmSync(work, { recursive: true, force: true });
    }
});

test("(round T1CUTACTORS) a cutscene's character animation carries THUG2's no-cache flag; nothing else in it changes", () => {
    const clip = Buffer.alloc(0x20, 7);
    clip.writeUInt32LE(1, 0);
    clip.writeUInt32LE(0x06800000, 4);
    const out = cuts.cutsceneClip(clip);
    assert.equal(out.readUInt32LE(4), 0x06801000);
    assert.equal(clip.readUInt32LE(4), 0x06800000); // (a copy)
    assert.deepEqual(out.subarray(8), clip.subarray(8));
});
