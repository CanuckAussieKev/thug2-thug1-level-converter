// NOT ORIGINAL - (round T1CAS) THUG1's Create-a-Skater files for the THUG1 career's own Create-a-Skater: its skater parts'
// models and the textures its part lists swap in, read from the user's THUG1 install and made THUG2's.
//
// - Where: THUG1's skater parts are in Data\pre\skaterparts.pre (models\skater_male\..., skater_female\, skater_secret\:
//   <part>.skin.xbx, .tex.xbx, .cas.xbx) and the textures its part lists name (`with="textures\boards\PR_AL_deck01"`) are
//   <name>.img.xbx in the same archive (textures\boards\, logos\, board_layers\, skater_male\, skater_ns\) - some also loose
//   in Data\textures (<name>.img, the same bytes). Every archive of Data\pre is indexed, the first one's file kept
//   (thug1_models.archiveIndex), then the loose files.
// - Skins: every skater part is skinned to THUG1's skater skeleton, THPS5_human (55 bones; THUG2 ships the file
//   byte-identical and loads it for none of its own skaters). A part is THUG2's skin by thug1.toThug2Skin on that
//   skeleton's bones, as THUG1's people are (thug1_peds.ts); the caller re-skins it onto the skater's skeleton.
// - Textures: a part's .tex.xbx made THUG2's texel order (tex.toThug2Textures, THUG.exe's loader unswizzles uncompressed
//   levels); a loose picture (.img.xbx) is THUG2's format already (the same header and swizzled texels - THUG2's
//   image loader, 0x004E0790, reads THUG1's files as they are; its u32 +4 is unread) and is copied as it is.
// - The skeleton: THPS5_human's bones, parents and rest pose (the pose its skins are modelled in).

import * as fs from "node:fs";
import * as path from "node:path";
import { findArchive } from "thug2-level-converter-core/level_port/archive_files.ts";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as tex from "thug2-level-converter-core/level_port/tex.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { type Quat, readSkeleton, type Vec } from "thug2-level-converter-core/level_port/thug2_skeleton.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import * as thug1 from "./thug1.ts";
import { archiveIndex } from "./thug1_models.ts";

export const SKELETON = "THPS5_human";
export const SKELETON_FILE = "skeletons\\THPS5_human.ske.xbx";
export const BONES = 55;

export interface CasSkeleton {
    ids: number[]; // the bones' name checksums
    parents: number[]; // -1: the root
    rest: { q: Quat; t: Vec }[]; // local (Hamilton)
}

export interface CasModel {
    skin: Buffer; // THUG2's .skin.xbx, on THPS5_human's bones
    tex: Buffer; // THUG2's .tex.xbx
    cas: Buffer | null; // THUG1's .cas.xbx as it is (THUG2's format: the part's flags)
}

export class Thug1CasFiles {
    private readonly files: Map<string, [string, string]>;
    private readonly data: string;

    // install: THUG1's install (its Data folder found in it, without regard to case)
    constructor(install: string) {
        const data = findCaseless(install, "data") ?? findCaseless(install, "game", "data");
        if (data === null) throw new FormatError(`${install}: no THUG1 data folder`);
        this.data = data;
        const pre = findCaseless(data, "pre");
        if (pre === null) throw new FormatError(`${data}: no pre folder`);
        this.files = archiveIndex(pre, ["models\\", "textures\\", "skeletons\\"]);
    }

    private read(file: string): Buffer | null {
        const at = this.files.get(file.toLowerCase().replaceAll("/", "\\"));
        return at === undefined ? null : prx.find(at[0], at[1]);
    }

    // THPS5_human: the skeleton THUG1's skater parts are skinned to.
    skeleton(): CasSkeleton {
        const bytes = this.read(SKELETON_FILE);
        if (bytes === null) throw new FormatError(`THUG1: no ${SKELETON_FILE}`);
        const count = bytes.readUInt32LE(8);
        const ids: number[] = [];
        for (let i = 0; i < count; i++) ids.push(bytes.readUInt32LE(12 + 4 * i));
        const read = readSkeleton(bytes, SKELETON_FILE);
        return { ids, parents: read.parents, rest: read.rest };
    }

    // A part's model (`rel`: its path under models\ as the part list names it, without models\ - "skater_male/head_hawk.skin"),
    // or null when THUG1's archives haven't it. Throws FormatError on a model it can't read.
    model(rel: string): CasModel | null {
        const base = `models\\${rel.replaceAll("/", "\\").replace(/\.skin$/i, "")}`;
        const skin = this.read(`${base}.skin.xbx`);
        const texture = this.read(`${base}.tex.xbx`);
        if (skin === null || texture === null) return null;
        const scene = thug2Scene.writeScene(thug1.toThug2Skin(thug1.readScene(skin, rel), rel, BONES));
        const textures = tex.readTex(texture, `${base}.tex.xbx`);
        tex.toThug2Textures(textures);
        tex.checkLoadable(textures, rel);
        return { skin: scene, tex: tex.writeTex(textures), cas: this.read(`${base}.cas.xbx`) };
    }

    // A texture a part list swaps in (`rel`: its path under textures\ without the extension - "boards/PR_AL_deck01"):
    // THUG2's picture file, or null when THUG1 hasn't it.
    texture(rel: string): Buffer | null {
        const inArchive = this.read(`textures\\${rel.replaceAll("/", "\\")}.img.xbx`);
        if (inArchive !== null) return inArchive;
        const parts = rel.split(/[\\/]/);
        const loose =
            findCaseless(this.data, "textures", ...parts.slice(0, -1), `${parts.at(-1)}.img.xbx`) ??
            findCaseless(this.data, "textures", ...parts.slice(0, -1), `${parts.at(-1)}.img`);
        return loose === null ? null : fs.readFileSync(loose);
    }

    // A file of THUG1's archives by its path (Levels\CAS_BEDROOM\CAS_BEDROOM_scripts.qb), or null.
    archived(file: string): Buffer | null {
        return this.read(file);
    }

    // A level's own script file (`Levels\<level>\<level>_scripts.qb` in Data\pre\<level>.pre), or null.
    levelScripts(level: string): Buffer | null {
        const pre = findArchive(this.data, "pre", `${level}.pre`);
        return pre === null ? null : prx.find(pre, path.win32.join("Levels", level, `${level}_scripts.qb`));
    }
}
