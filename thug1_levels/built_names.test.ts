// (round TWIN7) The level's scripts a name built at run time can be: THUG1's car_begin_driving_run builds
// "%l_KillVehicles" with the level prefix - New Jersey's NJ_KillVehicles (and "NJ_%i" a counter's name: no script).
import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { Source } from "thug2-level-converter-core/level_port/script_port.ts";
import { builtNameRoots } from "./thug1_port.ts";

const u32 = (v: number): Buffer => Buffer.from(new Uint32Array([v]).buffer);
const name = (s: string): Buffer => Buffer.concat([Buffer.from([0x16]), u32(checksum(s))]);
const str = (s: string): Buffer => {
    const text = Buffer.from(`${s}\0`, "latin1");
    return Buffer.concat([Buffer.from([0x1b]), u32(text.length), text]);
};
const script = (s: string, ...body: Buffer[]): Buffer =>
    Buffer.concat([Buffer.from([0x23]), name(s), Buffer.from([0x01]), ...body, Buffer.from([0x01, 0x24, 0x01])]);
const source = (label: string, data: Buffer, names: string[]): Source => {
    const s = new Source(Buffer.concat([data, Buffer.from([0x00])]), label);
    for (const n of names) s.names.set(checksum(n), n);
    return s;
};

test("builtNameRoots: a level script a FormatText ChecksumName format text can build", () => {
    const shared = source(
        "car_scripts.qb",
        Buffer.concat([
            script(
                "car_begin_driving_run",
                name("FormatText"),
                name("ChecksumName"),
                Buffer.from([0x07]),
                name("ReadyLevelScript"),
                str("%l_KillVehicles"),
            ),
            script("any_name", name("FormatText"), name("ChecksumName"), Buffer.from([0x07]), name("x"), str("NJ_%i")),
        ]),
        ["car_begin_driving_run", "any_name"],
    );
    const level = source("nj_scripts.qb", Buffer.concat([script("NJ_KillVehicles"), script("NJ_Other")]), [
        "NJ_KillVehicles",
        "NJ_Other",
    ]);
    assert.deepEqual(builtNameRoots([shared, level], [level], "NJ"), [checksum("NJ_KillVehicles")]);
    assert.deepEqual(builtNameRoots([shared, level], [level], "NY"), []);
});
