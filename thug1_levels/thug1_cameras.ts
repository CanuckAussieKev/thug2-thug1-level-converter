// NOT ORIGINAL - THUG1's level camera animations (a level's LoadCameras: the goals' intro / start / success cameras)
// brought into the converted level, loaded by the level's own LoadCameras as THUG1's level loads them (round
// T1GOALSCRIPTS: no THUG1 level had them - 14 goal cameras the career's goals name found nothing).
//
// THUG1's camera .ska.xbx is THUG2's form as it is: float-key animations (flags 0x1E000000, or 0x1E400000 with i16 key
// counts), the per-bone counts' end aligned to 4 before the keys - the layout THUG2's loader reads (the decomp's
// src/formats/anim_format.cpp lay_out_animation; THPS4's files lack the padding, thps4_cameras.ts). Proven on the data:
// every one of THUG1's 60 level cameras in its archives (u8 counts or i16) ends exactly at its file's end with the keys
// read from the aligned offset, and the u8-count ones read from the unaligned one run past it. So the files are copied
// byte for byte. Their custom keys are all of kind 1 (none is a script key, kind 4 - nothing for the scripts to bring).
//
// LoadObjectAnims: every THUG1 level's is empty - nothing to bring.

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { decodeLatin1 } from "thug2-level-converter-core/lib/text.ts";

export interface LevelCamera {
    asset: string; // the asset's name (the goals' *_cam_anim, PlaySkaterCamAnim name=)
    stem: string; // its file's name in LoadCameras' path ("levels\\NJ\\G_COLLECT_CameraStart.ska": G_COLLECT_CameraStart)
    data: Buffer;
}

export interface Cameras {
    cameras: LevelCamera[];
    missing: string[]; // paths the source's LoadCameras names that its archives haven't
}

// The cameras the THUG1 level's LoadCameras (`LoadAsset "levels\\<lvl>\\<x>.ska" <asset>`, in `file`, the level's .qb)
// loads, from the level's archive files (`files`: names in lower case, as levelFiles keeps them).
export function levelCameras(file: qb.QbFile, files: ReadonlyMap<string, Buffer>): Cameras {
    const out: Cameras = { cameras: [], missing: [] };
    const lines = file.scripts.get(checksum("LoadCameras"));
    if (lines === undefined) return out;
    const loadAsset = checksum("LoadAsset");
    for (const line of lines) {
        const at = line.findIndex(([t, p]) => t === 0x16 && p.readUInt32LE(0) === loadAsset);
        if (at < 0) continue;
        const pathTok = line.slice(at + 1).find(([t]) => t === 0x1b || t === 0x1c);
        const nameTok = line.slice(at + 1).find(([t]) => t === 0x16);
        if (pathTok === undefined || nameTok === undefined) continue;
        const source = decodeLatin1(qb.rstripNul(pathTok[1]));
        const data = files.get(`${source.toLowerCase().replaceAll("/", "\\")}.xbx`);
        if (data === undefined) {
            out.missing.push(source);
            continue;
        }
        const stem = source
            .split(/[\\/]/)
            .at(-1)!
            .replace(/\.ska$/i, "");
        out.cameras.push({ asset: file.names.get(nameTok[1].readUInt32LE(0)) ?? stem, stem, data });
    }
    return out;
}

// The cameras written into the converted level's folder (<stem>.ska.xbx) and the level's LoadCameras loading them
// (NeverScript; "" for none) - each named with desc=, as THUG2's own levels' LoadCameras (a bare name is not the
// asset's name in THUG2: it would be known only by its path). THUG2's load_level runs LoadCameras after the level's .qb
// files (not in network games).
export function writeCameras(cameras: readonly LevelCamera[], levelDir: string, level: string): string {
    if (!cameras.length) return "";
    const lines: string[] = [];
    for (const c of cameras) {
        fs.writeFileSync(path.join(levelDir, `${c.stem}.ska.xbx`), c.data);
        lines.push(`    LoadAsset "levels\\\\${level}\\\\${c.stem}.ska" desc=${c.asset}`);
    }
    return `script LoadCameras {\n${lines.join("\n")}\n}\n`;
}
