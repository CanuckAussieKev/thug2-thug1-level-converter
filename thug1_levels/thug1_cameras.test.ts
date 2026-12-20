// NOT ORIGINAL - thug1_cameras.ts (round T1GOALSCRIPTS): a THUG1 level's LoadCameras read, its cameras copied as they
// are and loaded by the converted level's LoadCameras under their asset names.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import type * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { levelCameras, writeCameras } from "./thug1_cameras.ts";

const name = (text: string): [number, Buffer] => {
    const p = Buffer.alloc(4);
    p.writeUInt32LE(checksum(text));
    return [0x16, p];
};
const str = (text: string): [number, Buffer] => [0x1b, Buffer.from(`${text}\0`, "latin1")];

test("levelCameras / writeCameras: LoadCameras' files, byte for byte, named with desc=", () => {
    // script LoadCameras { LoadAsset "levels\\NJ\\G_Cam.ska" G_Cam / LoadAsset "levels\\NJ\\G_Gone.ska" G_Gone }
    const file = {
        scripts: new Map([
            [
                checksum("LoadCameras"),
                [
                    [name("LoadAsset"), str("levels\\NJ\\G_Cam.ska"), name("G_Cam")],
                    [name("LoadAsset"), str("levels\\NJ\\G_Gone.ska"), name("G_Gone")],
                ],
            ],
        ]),
        names: new Map([[checksum("G_Cam"), "G_Cam"]]),
    } as unknown as qb.QbFile;
    const data = Buffer.from([1, 0, 0, 0, 0, 0, 0, 0x1e]);
    const cams = levelCameras(file, new Map([["levels\\nj\\g_cam.ska.xbx", data]]));
    assert.deepEqual(cams.missing, ["levels\\NJ\\G_Gone.ska"]);
    assert.equal(cams.cameras.length, 1);
    assert.deepEqual(cams.cameras[0], { asset: "G_Cam", stem: "G_Cam", data });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "thug1-cams-"));
    try {
        const text = writeCameras(cams.cameras, dir, "nj");
        assert.equal(text, 'script LoadCameras {\n    LoadAsset "levels\\\\nj\\\\G_Cam.ska" desc=G_Cam\n}\n');
        assert.ok(fs.readFileSync(path.join(dir, "G_Cam.ska.xbx")).equals(data));
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
    assert.equal(writeCameras([], dir, "nj"), "");
    // (a level without LoadCameras: none)
    assert.deepEqual(levelCameras({ scripts: new Map(), names: new Map() } as unknown as qb.QbFile, new Map()), {
        cameras: [],
        missing: [],
    });
});
