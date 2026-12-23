// (round TWIN7, D-50) THUG1's own anim lists: the animations a list names, through the globals it names.
import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { listAnims } from "./thug1_port.ts";

test("listAnims: a list's animations, a list named by another (Tombstone_goal_spectate = Tombstone_goal_wait)", () => {
    const n = (s: string): Name => new Name(checksum(s));
    const anims = new Set(["Ped_Tombstone_Chisel1", "Ped_Tombstone_Inspect", "Ped_M_Idle1"].map(checksum));
    const globals = new Map<number, ReturnType<typeof n> | Struct[] | number>([
        [
            checksum("Tombstone_goal_wait"),
            [
                new Struct([[n("anims"), [n("Ped_Tombstone_Chisel1")]]]),
                new Struct([
                    [n("anims"), [n("Ped_Tombstone_Inspect")]],
                    [n("random_speed_low"), n("MinAnimSpeed")],
                ]),
            ],
        ],
        [checksum("Tombstone_goal_spectate"), n("Tombstone_goal_wait")],
        [checksum("MinAnimSpeed"), 0.9],
    ]);
    const got = listAnims(checksum("Tombstone_goal_spectate"), globals, (a) => anims.has(a));
    assert.deepEqual([...got].sort(), [checksum("Ped_Tombstone_Chisel1"), checksum("Ped_Tombstone_Inspect")].sort());
    // (a list naming itself doesn't loop)
    globals.set(checksum("Loop"), n("Loop"));
    assert.equal(listAnims(checksum("Loop"), globals, (a) => anims.has(a)).size, 0);
});
