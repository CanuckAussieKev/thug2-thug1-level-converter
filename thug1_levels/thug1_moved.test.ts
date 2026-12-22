import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { movedObjects } from "./thug1_port.ts";

test("movedObjects: the names a script calls a motion member on (round T1BRING2)", () => {
    const name = (n: string): scriptPort.Tok =>
        new scriptPort.Tok(0x16, Buffer.from(new Uint32Array([checksum(n)]).buffer), 0);
    const colon = new scriptPort.Tok(0x42, Buffer.alloc(0), 0);
    const source = Object.assign(Object.create(scriptPort.Source.prototype), {
        scripts: new Map([
            [1, [name("Mover"), colon, name("Obj_MoveToRelPos"), name("Still"), colon, name("Obj_GetId")]],
        ]),
    }) as scriptPort.Source;
    const thug2 = {
        members: new Map<number, string[]>([
            [checksum("Obj_MoveToRelPos"), ["motion"]],
            [checksum("Obj_GetId"), ["object"]],
        ]),
    } as unknown as scriptPort.Thug2;
    assert.deepEqual([...movedObjects([source], thug2)], [checksum("Mover")]);
});
