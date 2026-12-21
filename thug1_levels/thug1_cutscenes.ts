// NOT ORIGINAL - THUG1's cutscenes (Data\cutscenes\<name>.cut, 43 files: the story's Intro_01 / Intro_02 / NJ_01V ...)
// in the form THUG2's cutscene reader loads (the decomp's src/engine/objects/cutscene_package.cpp load_from_bundle,
// cutscene_load.cpp add_objects) - round T1CUT.
//
// The container is THUG2's: u32 1, u32 count, then count x {u32 offset, u32 size, u32 name, u32 type}, the assets after
// it. What each asset type is in THUG1 against THUG2 (read from both games' files):
//   0x05CA1497 the camera animation, 0x2E4BF21B the objects' animation: float-key animations (flags 0x10000000), THUG2's
//              format (THUG2's decoder reads THUG1's flags - its own files have 0x1000 / 0x10000 / 0x100000 more): as they are.
//   0xEAB51346 a character's animation: THUG1's compressed .ska (flags 0x06800000) - a key may be an index into THUG1's
//              standard key tables, which THUG2's aren't: the keys written out (thug1.untableAnim), as the levels' peds'.
//   0x1512808D a model's textures: THUG2's .tex format, paletted / swizzled levels as THUG2 reads them (tex.toThug2Textures).
//   0x0524FD4E an unskinned model (sectors without weights): THUG1's scene layout -> THUG2's (thug1.toThug2Model).
//   0xFD8697E1 a skinned model: THUG1's skin layout -> THUG2's (thug1.toThug2Skin on the skeleton its object names).
//   0xFFC529F4 the skin's CAS stub, 0x2CD4107D its colours: the same bytes in both games - as they are.
//   0x2BBEA5C3 the cutscene's script file (its CutKey_<name>_<frame> event scripts, the people it creates): THUG1's
//              scripts, translated by the caller (translateQb) - THUG2's token format, THUG1's commands and names.
//   0x5AC14717 the objects: u32 version (1), u32 count, count x {name, model, skeleton, anim, flags} - THUG2's own
//              version-1 table. THUG1 (THUG.exe 0x00508340) keeps an object's skeleton and animation when the bundle has
//              a skin for its model; THUG2's version-1 path (0x004648D0) never does - only its version-2 parameter
//              structure's keep-skeleton flag (0x0CBEC8AC, name unknown) keeps them. So the converter marks THUG1's
//              rule in the record: flags bit 29 (NOT ORIGINAL; THUG2's own tables never set it - bits 30 / 31 are its
//              skater marks), which the decomp's objects_from_table turns into that flag.
// THUG2's cutscenes carry the skeletons their objects use (0xEDD8D75F, one per object, each a name of the cutscene's
// own); THUG1's name the game's (THPS5_human, Head_Cas_Male01, the people's and props' own - THUG1 loads them all at
// start-up: scripts\game\skeleton.qb). THUG2 loads few of them, and some under the same names with other bones
// (Head_Cas_Male01). So each skeleton a THUG1 cutscene's objects name is brought into the cutscene as THUG2's are - its
// THUG1 file under a name of the cutscene's own (CUTSCENE_SKELETON) - and the objects name that: loaded and unloaded
// with the cutscene, never in the way of a skeleton of the same name the game has loaded.
//
// Output: cutscenes\<name>.cut.xbx, where THUG1's PlayCutscene name="cutscenes\\<name>.cut" finds it - except a name
// THUG2's own Data\cutscenes has (THUG1's Test.cut, THUG2's TEST.cut: the overlay would shadow THUG2's), which goes to
// cutscenes\thug1\ (FOLDER) and the career's PlayCutscene of it there (thug1_career.ts cutsceneEdits).

import * as fs from "node:fs";
import * as path from "node:path";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import * as tex from "thug2-level-converter-core/level_port/tex.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { hex8 } from "thug2-level-converter-core/lib/text.ts";
import * as thug1 from "./thug1.ts";

export const FOLDER = "cutscenes\\thug1"; // (a name THUG2 has: cutscenes\thug1\<name>.cut.xbx)

// THUG2's own cutscenes' names (lower case, without the extension): Data\cutscenes\<name>.cut.xbx.
export function thug2Cutscenes(thug2: string): Set<string> {
    const dir = path.join(thug2, "Data", "cutscenes");
    if (!fs.existsSync(dir)) return new Set();
    return new Set(
        fs
            .readdirSync(dir)
            .filter((f) => /\.cut\.xbx$/i.test(f))
            .map((f) => f.slice(0, -".cut.xbx".length).toLowerCase()),
    );
}

// Where a THUG1 cutscene goes in THUG2's data (the path PlayCutscene names, without .xbx).
export function cutscenePath(name: string, thug2: ReadonlySet<string>): string {
    return thug2.has(name.toLowerCase()) ? `${FOLDER}\\${name}.cut` : `cutscenes\\${name}.cut`;
}

export const TYPE = {
    camera: 0x05ca1497,
    objectAnim: 0x2e4bf21b,
    qb: 0x2bbea5c3,
    anim: 0xeab51346,
    textures: 0x1512808d,
    model: 0x0524fd4e,
    skin: 0xfd8697e1,
    cas: 0xffc529f4,
    colours: 0x2cd4107d,
    objects: 0x5ac14717,
    skeleton: 0xedd8d75f, // (THUG2's; THUG1's cutscenes have none)
    parameters: 0x508ae2f2, // (THUG2's version-2 parameters; THUG1's have none)
} as const;

// The NOT ORIGINAL record flag: keep the object's skeleton and animation (THUG1's rule, read by the decomp's
// objects_from_table as the keep-skeleton flag).
export const KEEP_SKELETON_BIT = 1 << 29;

// (round T1CUTACTORS) A cutscene's character animation carries THUG2's no-cache flag, as all 1,899 of THUG2's own
// cutscene clips do (flags 0x06911000 / 0x06911100): the engine then samples it from its keys
// (JointClipFrames::get_frames) instead of copying it into the animation cache, whose bones' 16-bit byte offsets
// (the reference build's 0x00485270 writes at offset & 0xFFFF) can't reach past 64 KB of keys - a long clip's later
// bones wrapped round onto its first ones (THUG1's cutscene clips: one key a frame, up to ~15,000 keys).
export const CUTSCENE_CLIP_FLAGS = 0x1000;
export function cutsceneClip(data: Buffer): Buffer {
    const out = Buffer.from(data);
    out.writeUInt32LE((out.readUInt32LE(4) | CUTSCENE_CLIP_FLAGS) >>> 0, 4);
    return out;
}
// THUG1's stand-ins for the player (THUG.exe 0x00508340: an object of these models plays as the skater itself)
const STAND_INS = new Set([checksum("Skater"), checksum("Player")]);
// Whether an object of the objects table plays as the skater (its model is a stand-in's).
export const isStandIn = (o: CutObject): boolean => STAND_INS.has(o.model);
const ANIM_TABLE_KEYS = 0x800000;

export interface Entry {
    name: number;
    type: number;
    data: Buffer;
}

export function readBundle(data: Buffer, name = "cut"): Entry[] {
    if (data.length < 8 || data.readUInt32LE(0) !== 1) throw new FormatError(`${name}: not a cutscene bundle`);
    const count = data.readUInt32LE(4);
    if (8 + count * 16 > data.length) throw new FormatError(`${name}: ${count} entries past the file`);
    const out: Entry[] = [];
    for (let i = 0; i < count; i++) {
        const at = 8 + i * 16;
        const offset = data.readUInt32LE(at);
        const size = data.readUInt32LE(at + 4);
        if (offset + size > data.length) throw new FormatError(`${name}: entry ${i} past the file`);
        out.push({
            name: data.readUInt32LE(at + 8),
            type: data.readUInt32LE(at + 12),
            data: Buffer.from(data.subarray(offset, offset + size)),
        });
    }
    return out;
}

// THUG2's layout: the table, then each asset aligned to 4 (THUG2's files: every offset a multiple of 4).
export function writeBundle(entries: readonly Entry[]): Buffer {
    const head = Buffer.alloc(8 + entries.length * 16);
    head.writeUInt32LE(1, 0);
    head.writeUInt32LE(entries.length, 4);
    const parts: Buffer[] = [head];
    let offset = head.length;
    entries.forEach((e, i) => {
        const pad = (4 - (offset % 4)) % 4;
        if (pad) parts.push(Buffer.alloc(pad));
        offset += pad;
        head.writeUInt32LE(offset, 8 + i * 16);
        head.writeUInt32LE(e.data.length, 8 + i * 16 + 4);
        head.writeUInt32LE(e.name >>> 0, 8 + i * 16 + 8);
        head.writeUInt32LE(e.type >>> 0, 8 + i * 16 + 12);
        parts.push(e.data);
        offset += e.data.length;
    });
    return Buffer.concat(parts);
}

export interface CutObject {
    name: number;
    model: number;
    skeleton: number;
    anim: number;
    flags: number;
}

export function readObjects(data: Buffer, name = "objects"): { version: number; objects: CutObject[] } {
    const version = data.readUInt32LE(0);
    const count = data.readUInt32LE(4);
    if (8 + count * 20 > data.length) throw new FormatError(`${name}: ${count} objects past the table`);
    const objects: CutObject[] = [];
    for (let i = 0; i < count; i++) {
        const w = (k: number): number => data.readUInt32LE(8 + i * 20 + k * 4);
        objects.push({ name: w(0), model: w(1), skeleton: w(2), anim: w(3), flags: w(4) });
    }
    return { version, objects };
}

export function writeObjects(version: number, objects: readonly CutObject[]): Buffer {
    const out = Buffer.alloc(8 + objects.length * 20);
    out.writeUInt32LE(version, 0);
    out.writeUInt32LE(objects.length, 4);
    objects.forEach((o, i) => {
        [o.name, o.model, o.skeleton, o.anim, o.flags].forEach((v, k) => {
            out.writeUInt32LE(v >>> 0, 8 + i * 20 + k * 4);
        });
    });
    return out;
}

// The name a cutscene's own copy of a skeleton is loaded under: the cutscene's and the skeleton's (THUG2's cutscenes'
// skeletons are names of their own too).
export function cutsceneSkeleton(cut: string, skeletonText: string): number {
    return checksum(`thug1_${cut}_${skeletonText}`);
}

export interface Skeletons {
    read(name: number): Buffer | null; // THUG1's skeleton file (.ske.xbx), or null
    text(name: number): string;
}

export interface ConvertOptions {
    cut: string; // the cutscene's name (Intro_01)
    skeletons: Skeletons;
    qTable: Buffer; // THUG1's standard key tables (Bits.pre anims\standardkeyQ.bin / T.bin)
    tTable: Buffer;
    // the script file translated for THUG2 (null: left out, the reason in the report)
    translateQb?: (data: Buffer) => { qb: Buffer | null; report: string[] };
}

export interface Converted {
    bundle: Buffer;
    counts: Map<string, number>;
    report: string[];
}

const count = (m: Map<string, number>, k: string, n = 1): void => {
    m.set(k, (m.get(k) ?? 0) + n);
};

// One THUG1 cutscene in THUG2's form (see the top). Throws FormatError on a file it can't read.
export function convertCutscene(data: Buffer, options: ConvertOptions): Converted {
    const { cut } = options;
    const entries = readBundle(data, cut);
    const counts = new Map<string, number>();
    const report: string[] = [];
    const table = entries.find((e) => e.type === TYPE.objects);
    const { version, objects } =
        table === undefined ? { version: 1, objects: [] as CutObject[] } : readObjects(table.data, `${cut} objects`);
    if (version !== 1) throw new FormatError(`${cut}: objects table version ${version}`);
    const skins = new Set(entries.filter((e) => e.type === TYPE.skin).map((e) => e.name));
    // (each skeleton the kept objects name: THUG1's file under the cutscene's own name)
    const brought = new Map<number, number>(); // THUG1's skeleton -> ours
    const skeletonEntries: Entry[] = [];
    const bonesOf = new Map<number, number>(); // THUG1's skeleton -> its bone count
    const skeletonFor = (skeleton: number): number | null => {
        const done = brought.get(skeleton);
        if (done !== undefined) return done;
        const file = options.skeletons.read(skeleton);
        if (file === null || file.length < 12 || file.readUInt32LE(0) !== 2) return null;
        const ours = cutsceneSkeleton(cut, options.skeletons.text(skeleton));
        brought.set(skeleton, ours);
        bonesOf.set(skeleton, file.readUInt32LE(8));
        skeletonEntries.push({ name: ours, type: TYPE.skeleton, data: file });
        return ours;
    };
    const out: CutObject[] = objects.map((o) => {
        // THUG1's rule (0x00508340): a stand-in keeps its skeleton and animation; another object does when the bundle
        // has a skin for its model
        const keeps = STAND_INS.has(o.model) || skins.has(o.model);
        if (!keeps || o.skeleton === 0) {
            if (!keeps) count(counts, "objects without a skin (no skeleton, as THUG1)");
            return { ...o, flags: keeps ? (o.flags | KEEP_SKELETON_BIT) >>> 0 : o.flags };
        }
        const ours = skeletonFor(o.skeleton);
        if (ours === null) {
            report.push(
                `${cut}: object ${hex8(o.name)}'s skeleton ${options.skeletons.text(o.skeleton)} not in THUG1's data`,
            );
            count(counts, "skeletons missing");
            return o;
        }
        count(counts, "objects keeping their skeleton");
        return { ...o, skeleton: ours, flags: (o.flags | KEEP_SKELETON_BIT) >>> 0 };
    });
    // (a skin's bones: the skeleton of the object of its model - a skater's face / sex variants are the names after it)
    const skinBones = (name: number): number => {
        for (let k = 0; k <= 4; k++) {
            const o = objects.find((x) => x.model === (name - k) >>> 0 && x.skeleton !== 0);
            const bones = o === undefined ? undefined : bonesOf.get(o.skeleton);
            if (bones !== undefined) return bones;
        }
        return 256; // (no object names it: the bone indices checked against nothing - the engine loads it unused)
    };
    const converted: Entry[] = [];
    for (const e of entries) {
        const label = `${cut} ${hex8(e.name)}`;
        switch (e.type) {
            case TYPE.anim:
            case TYPE.camera:
            case TYPE.objectAnim: {
                const flags = e.data.readUInt32LE(4);
                let data = e.data;
                if (flags & ANIM_TABLE_KEYS) {
                    data = thug1.untableAnim(e.data, options.qTable, options.tTable, label);
                    count(counts, "animations, table keys written out");
                } else {
                    count(counts, "animations as they are");
                }
                if (e.type === TYPE.anim) data = cutsceneClip(data); // (THUG2's cutscene clips' flag)
                converted.push({ ...e, data });
                break;
            }
            case TYPE.textures: {
                const t = tex.readTex(e.data, label);
                tex.toThug2Textures(t);
                tex.checkLoadable(t, label);
                converted.push({ ...e, data: tex.writeTex(t) });
                count(counts, "texture dictionaries");
                break;
            }
            case TYPE.model:
                converted.push({
                    ...e,
                    data: thug2Scene.writeScene(thug1.toThug2Model(thug1.readScene(e.data, label), label)),
                });
                count(counts, "models");
                break;
            case TYPE.skin:
                converted.push({
                    ...e,
                    data: thug2Scene.writeScene(
                        thug1.toThug2Skin(thug1.readScene(e.data, label), label, skinBones(e.name)),
                    ),
                });
                count(counts, "skins");
                break;
            case TYPE.objects:
                converted.push({ ...e, data: writeObjects(version, out) });
                break;
            case TYPE.qb: {
                if (options.translateQb === undefined) {
                    converted.push(e);
                    count(counts, "script files as they are");
                    break;
                }
                const r = options.translateQb(e.data);
                report.push(...r.report);
                if (r.qb === null) {
                    count(counts, "script files left out");
                    break;
                }
                converted.push({ ...e, data: r.qb });
                count(counts, "script files translated");
                break;
            }
            case TYPE.cas:
            case TYPE.colours:
                converted.push(e);
                break;
            default:
                throw new FormatError(`${label}: an asset of type ${hex8(e.type)}`);
        }
    }
    // (the skeletons first: an object made from the table finds its skeleton loaded - THUG2's own cutscenes have them
    // before their objects' table, the parameters)
    const bundle = writeBundle([...skeletonEntries, ...converted]);
    count(counts, "skeletons brought", skeletonEntries.length);
    return { bundle, counts, report };
}

// (round T1CUT2) A cutscene's music: both games stream `<cutscene>_<the skater's model name>`, else `<cutscene>`, from
// Data\streams\music\<checksum>.bik (THUG2: 0x00463BA0's names and the cutscene player's stream, the decomp's
// src/engine/objects/cutscene_play.cpp). The custom skater's model names differ: THUG1's streams are
// <cutscene>_male / _female (its Data\streams\music: 82 such of its 43 cutscenes, none by a pro's name), THUG2's engine
// asks for _Male1 / _Female1 (0x00647900 / 0x006478F8). Each THUG1 stream goes where THUG2's engine asks for it.
export const SKATER_MODEL_NAMES: ReadonlyMap<string, string> = new Map([
    ["", ""],
    ["_male", "_Male1"],
    ["_female", "_Female1"],
]);
export interface CutsceneStream {
    from: string; // THUG1's file (its Data\streams\music\<checksum>.bik)
    to: string; // the staging's streams\music\<checksum>.bik
    name: string; // THUG2's stream name
}
export function cutsceneStreams(
    cut: string,
    thug1Music: string, // THUG1's Data\streams\music
    thug2Music: string, // THUG2's Data\streams\music: its own streams stay its own
): { streams: CutsceneStream[]; clashes: string[] } {
    const streams: CutsceneStream[] = [];
    const clashes: string[] = [];
    for (const [thug1, thug2] of SKATER_MODEL_NAMES) {
        const from = path.join(thug1Music, `${hex8(checksum(`${cut}${thug1}`)).toLowerCase()}.bik`);
        if (!fs.existsSync(from)) continue;
        const file = `${hex8(checksum(`${cut}${thug2}`)).toLowerCase()}.bik`; // (the games' own spelling)
        if (fs.existsSync(path.join(thug2Music, file))) {
            clashes.push(`${cut}${thug2}`);
            continue;
        }
        streams.push({ from, to: `streams\\music\\${file}`, name: `${cut}${thug2}` });
    }
    return { streams, clashes };
}
