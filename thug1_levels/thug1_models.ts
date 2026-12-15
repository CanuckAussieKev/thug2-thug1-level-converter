// NOT ORIGINAL - THUG1's own models for the objects of its levels whose model THUG2 hasn't (round THUG1ALL, D-47 of the
// port decisions draft): the goal pick-ups (Florida's donuts and cash, Hawaii's leis, Manhattan's purses, Moscow's
// race pick-ups, San Diego's stickers...), the old-school THPS2 case, Moscow's tank, Vancouver's leaf blower - each
// node's model converted from THUG1's archives, by one rule: a vehicle or game object naming a model THUG2's
// Data\models hasn't gets THUG1's, wherever THUG1 has it. Before, such a vehicle was left out and such a game object
// kept as a node without a model (model="none", PC-THUG1-8).
//
// - Where: THUG1's models are in its archives (Data\pre\*.pre: models\<path>.mdl.xbx / .tex.xbx / .col.xbx / .qb, the
//   level's own <LV>.pre, Bits.pre...). They go to <staging>\models\<the same path>, where make_menu_level puts them in
//   the data overlay's models folder (ported_levels.installFiles) - the game looks for models\<path> there.
// - Scene (.mdl.xbx): thug1.toThug2Model - the sectors as a level's, each on its bone; a car's hierarchy objects as
//   they are. Textures (.tex.xbx): THUG2's format already (paletted ones made 32-bit, as the levels'). Collision
//   (.col.xbx, version 9): thug1.toThug2Col, as the level's (the reaches computed). The model's .qb (a car's rails,
//   its car-hop triggers): THUG2's token format already, as it is.
// - A model of a skinned game object (.skin - THUG1's skate shop's truck and jets on THPS5_human) is converted as
//   THUG1's people's skins are (thug1.toThug2Skin on its skeleton's bones).

import * as fs from "node:fs";
import * as path from "node:path";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as tex from "thug2-level-converter-core/level_port/tex.ts";
import * as thug2Col from "thug2-level-converter-core/level_port/thug2_col.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import * as thug1 from "./thug1.ts";

// A model as a node names it ("gameobjects\fl\donut_pickup\donut_pickup.mdl", "veh/ru/veh_tank_ru/veh_tank_ru.mdl"):
// lower case, backslashes - THUG2's file is models\<key>.xbx.
export function modelKey(model: string): string {
    return model.toLowerCase().replaceAll("/", "\\");
}

// Every file of THUG1's archives under `prefixes` (models\, skeletons\, anims\...): lower path (\) -> [archive, entry].
// The archives in name order, the first one's file kept (a model shipped in several levels' archives is the same file).
export function archiveIndex(pre: string, prefixes: readonly string[]): Map<string, [string, string]> {
    const files = new Map<string, [string, string]>();
    for (const archive of fs.readdirSync(pre).sort()) {
        if (!archive.toLowerCase().endsWith(".pre")) continue;
        const full = path.join(pre, archive);
        for (const _ of prx.entries(full, (n) => {
            const k = n.toLowerCase().replaceAll("/", "\\");
            if (prefixes.some((p) => k.startsWith(p)) && !files.has(k)) files.set(k, [full, n]);
            return false;
        })) {
            // (names only)
        }
    }
    return files;
}

export class Thug1Models {
    private readonly files: Map<string, [string, string]>;
    private readonly faceFlags: (flags: number) => number;
    private readonly bonesOf: (skeleton: number) => number | null;
    private readonly made = new Map<string, string | null>(); // folder|model key -> our model, null when not converted
    private readonly pending = new Map<string, [string, Buffer][]>(); // our model -> [file under models\, data]
    readonly failures = new Map<string, string>(); // model key -> why it isn't converted

    // pre: THUG1's Data\pre; faceFlags: a collision face's flags for THUG2 (the levels' rule); bonesOf: a THUG1
    // skeleton's bone count (a skinned model's) or null.
    constructor(pre: string, faceFlags: (flags: number) => number, bonesOf: (skeleton: number) => number | null) {
        this.files = archiveIndex(pre, ["models\\"]);
        this.faceFlags = faceFlags;
        this.bonesOf = bonesOf;
    }

    private read(file: string): Buffer | null {
        const at = this.files.get(file.toLowerCase());
        return at === undefined ? null : prx.find(at[0], at[1]);
    }

    // Whether THUG1's archives have the model (its scene file).
    has(model: string): boolean {
        return this.files.has(`models\\${modelKey(model)}.xbx`);
    }

    // The model converted (once) for the staging folder: our model name for the node (models\<folder>\<THUG1's path>;
    // `folder` "": THUG1's own path, for a model THUG2 hasn't), or null (the reason in failures). skeleton: the node's
    // SkeletonName (a skinned model's bones).
    bring(model: string, skeleton: number | null = null, folder = ""): string | null {
        const key = modelKey(model);
        const ours = folder ? `${folder}\\${key}` : key;
        const done = this.made.get(ours);
        if (done !== undefined) return done;
        let result: string | null = null;
        try {
            this.pending.set(ours, this.convert(key, skeleton, folder ? `${folder}\\` : ""));
            result = ours;
        } catch (e) {
            if (!(e instanceof FormatError || e instanceof RangeError)) throw e;
            this.failures.set(ours, e.message);
        }
        this.made.set(ours, result);
        return result;
    }

    // The model's .qb as THUG1 has it (its gap / trick scripts: Thug1Port.modelScriptRefs), or null.
    qb(model: string): Buffer | null {
        return this.read(`models\\${modelKey(model).replace(/\.(mdl|skin)$/, "")}.qb`);
    }

    private convert(key: string, skeleton: number | null, folder: string): [string, Buffer][] {
        const base = key.replace(/\.(mdl|skin)$/, "");
        const scene = this.read(`models\\${key}.xbx`);
        const texture = this.read(`models\\${base}.tex.xbx`);
        if (scene === null) throw new FormatError(`${key}: not in THUG1's archives`);
        if (texture === null) throw new FormatError(`${key}: its textures aren't in THUG1's archives`);
        const out: [string, Buffer][] = [];
        const read = thug1.readScene(scene, key);
        if (key.endsWith(".skin")) {
            const bones = skeleton === null ? null : this.bonesOf(skeleton);
            if (bones === null) throw new FormatError(`${key}: a skin on a skeleton THUG1 doesn't load`);
            out.push([`${key}.xbx`, thug2Scene.writeScene(thug1.toThug2Skin(read, key, bones))]);
            const cas = this.read(`models\\${base}.cas.xbx`);
            if (cas !== null) out.push([`${base}.cas.xbx`, cas]);
        } else {
            out.push([`${key}.xbx`, thug2Scene.writeScene(thug1.toThug2Model(read, key))]);
        }
        const textures = tex.readTex(texture, `${base}.tex.xbx`);
        tex.toThug2Textures(textures);
        out.push([`${base}.tex.xbx`, tex.writeTex(textures)]);
        const col = this.read(`models\\${base}.col.xbx`);
        if (col !== null) {
            const converted = thug1.toThug2Col(thug1.readCol(col, `${base}.col.xbx`), () => true, this.faceFlags, base);
            out.push([`${base}.col.xbx`, thug2Col.writeCol(converted)]);
        }
        const qb = this.qb(key);
        if (qb !== null) out.push([`${base}.qb`, qb]);
        return out.map(([file, data]) => [`${folder}${file}`, data]);
    }

    // The models converted so far into <staging>\models\. Returns a report line.
    write(staging: string): string {
        let bytes = 0;
        let files = 0;
        for (const parts of this.pending.values()) {
            for (const [file, data] of parts) {
                const target = path.join(staging, "models", ...file.split("\\"));
                fs.mkdirSync(path.dirname(target), { recursive: true });
                fs.writeFileSync(target, data);
                bytes += data.length;
                files += 1;
            }
        }
        const failed = [...this.failures].map(([k, v]) => `${k}: ${v}`).join("; ");
        return (
            `THUG1's own models (THUG2 hasn't them): ${this.pending.size} (${files} files, ` +
            `${(bytes / 1048576).toFixed(1)} MB); not converted: ${this.failures.size}${failed ? ` (${failed})` : ""}`
        );
    }

    // The models converted (keys).
    converted(): string[] {
        return [...this.pending.keys()].sort();
    }
}
