// NOT ORIGINAL - tests of round THUG1ALL's rules (no game data): THUG1's skeleton.qb read (skeletonFiles), a THUG1
// model in THUG2's form (toThug2Model: each sector on its bone, the hierarchy kept, no level-mesh bit), who runs a script
// (scriptRunners) - the inputs of the animation-command rule.

import assert from "node:assert/strict";
import { test } from "node:test";
import { MESH_THUG2 } from "thug2-level-converter-core/level_port/geometry.ts";
import { checksum, Name, QbFile, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { Source } from "thug2-level-converter-core/level_port/script_port.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import * as thug1 from "./thug1.ts";
import { skeletonFiles } from "./thug1_animals.ts";
import { NOT_ANIMATED, scriptRunners } from "./thug1_port.ts";

// QB bytes: a name token, a string token, `=`, a line end, a script's start / end, the file's end.
const nameT = (text: string): Buffer => {
    const b = Buffer.alloc(5);
    b[0] = 0x16;
    b.writeUInt32LE(checksum(text), 1);
    return b;
};
const stringT = (text: string): Buffer => {
    const b = Buffer.alloc(5);
    b[0] = 0x1b;
    b.writeUInt32LE(text.length + 1, 1);
    return Buffer.concat([b, Buffer.from(text, "latin1"), Buffer.from([0])]);
};
const EQ = Buffer.from([0x07]);
const EOL = Buffer.from([0x01]);
const script = (name: string, lines: Buffer[][]): Buffer =>
    Buffer.concat([
        Buffer.from([0x23]),
        nameT(name),
        EOL,
        ...lines.flatMap((l) => [...l, EOL]),
        Buffer.from([0x24]),
        EOL,
    ]);
const file = (...scripts: Buffer[]): Buffer => Buffer.concat([...scripts, Buffer.from([0x00])]);

test("skeletonFiles: each LoadSkeleton's file and its bare name, its animName= skipped", () => {
    const q = new QbFile(
        file(
            script("skeletonload_all", [
                [
                    nameT("LoadSkeleton"),
                    nameT("name"),
                    EQ,
                    stringT("skeletons/anl_dog.ske"),
                    nameT("dog"),
                    nameT("animName"),
                    EQ,
                    nameT("animload_anl_dog"),
                ],
                [nameT("LoadSkeleton"), nameT("name"), EQ, stringT("skeletons/car_6.ske"), nameT("car_6")],
            ]),
        ),
        "skeleton.qb",
        true,
    );
    const files = skeletonFiles(q);
    assert.equal(files.get(checksum("dog")), "skeletons/anl_dog.ske");
    assert.equal(files.get(checksum("car_6")), "skeletons/car_6.ske");
    assert.equal(files.has(checksum("animload_anl_dog")), false);
    assert.equal(files.size, 2);
});

test("toThug2Model: every sector keeps its bone, the hierarchy objects as they are, no level-mesh bit", () => {
    const material: thug2Scene.Material = {
        checksum: 0x1234,
        nameChecksum: 0x1234,
        alphaCutoff: 0,
        sorted: 0,
        drawOrder: 0,
        singleSided: 0,
        noBackfaceCull: 0,
        zBias: 0,
        grassify: 0,
        grassHeight: 0,
        grassLayers: 0,
        specularPower: 0,
        passes: [],
    } as unknown as thug2Scene.Material;
    const sector = (checksumValue: number, bone: number): thug1.Sector => ({
        checksum: checksumValue,
        bone,
        flags: thug2Scene.SEC_COLORS,
        bbox: [0, 0, 0, 1, 1, 1],
        sphere: [0, 0, 0, 1],
        positions: [
            [0, 0, 0],
            [1, 0, 0],
            [0, 1, 0],
        ],
        colors: [
            [128, 128, 128, 128],
            [128, 128, 128, 128],
            [128, 128, 128, 128],
        ],
        meshes: [
            {
                sphere: [0, 0, 0, 1],
                bbox: [0, 0, 0, 1, 1, 1],
                flags: 0x400,
                material: 0x1234,
                lods: [[0, 1, 2]],
                strip: [0, 1, 2],
            },
        ],
    });
    const tail = Buffer.from([1, 2, 3, 4]);
    const out = thug1.toThug2Model(
        { versions: [1, 1, 1], materials: [material], sectors: [sector(1, 0), sector(2, 5)], hierarchyCount: 2, tail },
        "test.mdl",
    );
    assert.deepEqual(
        out.sectors.map((s) => s.bone),
        [0, 5],
    );
    assert.equal(out.hierarchyCount, 2);
    assert.deepEqual(out.tail, tail);
    for (const s of out.sectors) for (const m of s.meshes) assert.equal(m.flags & MESH_THUG2, 0);
});

test("scriptRunners: a script's runners are the nodes whose trigger scripts reach it; the skater's and the level's are NOT_ANIMATED", () => {
    const source = new Source(
        file(
            script("TRG_Dog01Script", [[nameT("HI_LittleDog")]]),
            script("TRG_Dog02Script", [[nameT("HI_LittleDog")]]),
            script("HI_LittleDog", [[nameT("Obj_PlayAnim"), nameT("anim"), EQ, nameT("Run")]]),
            script("TRG_RailScript", [[nameT("HI_Shared")]]),
            script("TRG_SharkScript", [[nameT("HI_Shared")]]),
            script("HI_Shared", [[nameT("wait")]]),
        ),
        "level",
        true,
    );
    const node = (name: string, cls: string, trigger: string): Struct =>
        new Struct([
            [new Name(checksum("Name")), new Name(checksum(name))],
            [new Name(checksum("Class")), new Name(checksum(cls))],
            [new Name(checksum("TriggerScript")), new Name(checksum(trigger))],
        ]);
    const names = new Map(
        ["Pedestrian", "RailNode", "Class", "Name", "TriggerScript"].map((t) => [checksum(t), t] as [number, string]),
    );
    const runners = scriptRunners(
        [source],
        [
            node("TRG_Dog01", "Pedestrian", "TRG_Dog01Script"),
            node("TRG_Dog02", "Pedestrian", "TRG_Dog02Script"),
            node("TRG_Rail", "RailNode", "TRG_RailScript"),
            node("TRG_Shark", "Pedestrian", "TRG_SharkScript"),
        ],
        names,
        new Map(),
        undefined,
    );
    assert.deepEqual(
        [...(runners.get(checksum("HI_LittleDog")) ?? [])].sort(),
        [checksum("TRG_Dog01"), checksum("TRG_Dog02")].sort(),
    );
    assert.deepEqual(
        [...(runners.get(checksum("HI_Shared")) ?? [])].sort(),
        [NOT_ANIMATED, checksum("TRG_Shark")].sort(),
    );
});
