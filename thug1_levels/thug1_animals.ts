// NOT ORIGINAL - THUG1's skeletons THUG2 doesn't load, and THUG1's animals as themselves (round THUG1ALL, D-48 / D-49 of
// the port decisions draft).
//
// Skeletons (Thug1Skeletons): a node's SkeletonName is one THUG1's scripts\game\skeleton.qb loads (`LoadSkeleton
// name="skeletons/car_6.ske" car_6`, `... "skeletons/anl_dog.ske" dog animName=animload_anl_dog`). THUG2 makes an object
// only on a skeleton it has loaded (0x004A3D30 reads through a null otherwise - Hawaii's bus and Vancouver's tour buses,
// car_6, crashed THUG2 before they were left out), and its skeleton.qb loads fewer than THUG1's. So a node's skeleton
// THUG2 doesn't load is THUG1's own file, brought as skeletons\THUG1_<THUG1's name>.ske.xbx (THUG1's .ske.xbx is
// THUG2's format: version 2, bones, ids, parents, mirrors, the rest pose - THUG2 ships THUG1's car_6 and THPS5_human byte
// for byte) and loaded under that name by the level's load_level_anims; the node names it so. (Under a name of our own:
// THUG2's ped_add_components turns a skeleton named `shark` into its own anl_shark.)
//
// Animals (Thug1Animals): every THUG1 ped on a skeleton other than its people's - Hawaii's dogs and shark, Florida's
// gator, goat and pigeons, Manhattan's and Moscow's pigeons, San Jose's MonsterPed crowd - one rule, by the node's
// skeleton (no list of animals): a person's skeleton is THPS5_human's or Ped_Female's file byte for byte (thug1_peds.ts
// brings THUG1's people on them); any other THUG1 skeleton is a creature of its own. Such a ped is made as THUG1 made it
// (Class=Pedestrian, its Type, NoPedLogic where THUG1's has it, its trigger script - HI_LittleDog's random walk, the
// crowd's PlayAnims_CrowdX), with:
// - its skeleton: THUG1's (above);
// - its model: the node's (animals\anl_dog\anl_dog.skin, peds\ped_crowds\ped_crowdc_01.skin) converted as THUG1's
//   people's skins are, on the skeleton's bones (thug1_models.ts), to models\THUG1_Peds\<THUG1's path>;
// - its animations: the node's AnimName is THUG1's set (allanims.qb animload_anl_dog: LoadAnim name="anims\anl_dog\
//   Walk.ska" descChecksum=Walk ...); every animation of it is brought (anims\THUG1\<THUG1's path>, thug1_peds.ts
//   untableAnim) and loaded by animload_THUG1_<set> under the skeleton's name - the reference THUG2 looks an object's
//   animations up by (ReferenceChecksum, else the skeleton's name). The level's load_level_anims runs the script.
// The animation commands of the scripts they run are kept where the animations are theirs (thug1_port.ts AnimCommands).

import * as fs from "node:fs";
import * as path from "node:path";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, type Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { decodeLatin1, hex8 } from "thug2-level-converter-core/lib/text.ts";
import { archiveIndex, type Thug1Models } from "./thug1_models.ts";
import { MODELS, type Thug1Peds } from "./thug1_peds.ts";

export const PREFIX = "THUG1_";
// THUG1's people's skeletons (thug1_peds.ts): every skeleton whose file is one of these byte for byte is a person's.
export const PEOPLE = ["THPS5_human", "Ped_Female"] as const;

// The skeletons a skeleton.qb loads: their name (checksum) -> file ("skeletons/anl_dog.ske"). Each LoadSkeleton's
// name="<file>" and its one bare name; its other key=value pairs (animName=...) skipped.
export function skeletonFiles(file: qb.QbFile): Map<number, string> {
    const out = new Map<number, string>();
    const load = checksum("LoadSkeleton");
    const nameKey = checksum("name");
    for (const lines of file.scripts.values()) {
        for (const line of lines) {
            const at = line.findIndex(([t, p]) => t === 0x16 && p.readUInt32LE(0) === load);
            if (at < 0) continue;
            let text = "";
            let skeleton = 0;
            for (let i = at + 1; i < line.length; i++) {
                const [t, p] = line[i]!;
                if (t !== 0x16) continue;
                if (line[i + 1]?.[0] === 0x07) {
                    const [vt, vp] = line[i + 2] ?? [0, Buffer.alloc(0)];
                    if (p.readUInt32LE(0) === nameKey && vt === 0x1b) text = decodeLatin1(qb.rstripNul(vp));
                    i += 2;
                } else if (!skeleton) skeleton = p.readUInt32LE(0);
            }
            if (text && skeleton && !out.has(skeleton)) out.set(skeleton, text);
        }
    }
    return out;
}

export class Thug1Skeletons {
    readonly names = new Map<number, string>();
    readonly files: Map<number, string>; // THUG1's skeleton name -> its file (skeletons/anl_dog.ske)
    readonly people = new Set<number>(); // the people's skeletons (PEOPLE and every byte-identical one)
    private readonly archives: Map<string, [string, string]>;
    private readonly brought = new Map<number, string>(); // THUG1's name -> ours
    private readonly data = new Map<string, Buffer>(); // ours -> .ske.xbx

    constructor(pre: string) {
        const q = prx.find(path.join(pre, "qb.pre"), "scripts\\game\\skeleton.qb");
        if (q === null) throw new FormatError(`${pre}: THUG1's scripts\\game\\skeleton.qb not found`);
        const file = new qb.QbFile(q, "skeleton.qb", true);
        for (const [k, v] of file.names) this.names.set(k, v);
        this.files = skeletonFiles(file);
        this.archives = archiveIndex(pre, ["skeletons\\"]);
        const people = PEOPLE.map((p) => this.read(checksum(p))).filter((b): b is Buffer => b !== null);
        for (const name of this.files.keys()) {
            const bytes = this.read(name);
            if (bytes !== null && people.some((p) => p.equals(bytes))) this.people.add(name);
        }
    }

    read(name: number): Buffer | null {
        const file = this.files.get(name);
        const at =
            file === undefined ? undefined : this.archives.get(`${file.toLowerCase().replaceAll("/", "\\")}.xbx`);
        return at === undefined ? null : prx.find(at[0], at[1]);
    }

    text(name: number): string {
        return this.names.get(name) ?? `#${hex8(name)}`;
    }

    // Our name for THUG1's skeleton brought for the level (THUG1_<name>), or null when THUG1 hasn't it.
    bring(name: number): string | null {
        const done = this.brought.get(name);
        if (done !== undefined) return done;
        const bytes = this.read(name);
        if (bytes === null || bytes.length < 12 || bytes.readUInt32LE(0) !== 2) return null;
        const ours = `${PREFIX}${this.text(name).replace(/[^A-Za-z0-9_]/g, "_")}`;
        this.brought.set(name, ours);
        this.data.set(ours, bytes);
        return ours;
    }

    // THUG1's skeleton's bone count, or null.
    bones(name: number): number | null {
        const bytes = this.read(name);
        return bytes === null || bytes.length < 12 ? null : bytes.readUInt32LE(8);
    }

    // The NeverScript lines loading our skeletons `ours`.
    static loads(ours: Iterable<string>): string[] {
        return [...ours].sort().map((s) => `    LoadSkeleton name="skeletons/${s}.ske" ${s}`);
    }

    write(staging: string): number {
        let bytes = 0;
        for (const [ours, data] of this.data) {
            const target = path.join(staging, "skeletons", `${ours}.ske.xbx`);
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.writeFileSync(target, data);
            bytes += data.length;
        }
        return bytes;
    }

    count(): number {
        return this.data.size;
    }
}

// What a THUG1 animal node becomes: the names its THUG2 node carries.
export interface Animal {
    skeleton: string; // THUG1_<THUG1's skeleton>: the skeleton and the animations' reference
    anims: string; // animload_THUG1_<THUG1's set>: the set's script
    model: string; // THUG1_Peds\<THUG1's path>.skin
    set: number; // THUG1's set (its animload_ script)
}

export class Thug1Animals {
    private readonly skeletons: Thug1Skeletons;
    private readonly peds: Thug1Peds;
    private readonly models: Thug1Models;
    private readonly made = new Map<string, Animal | null>();
    readonly failures = new Map<string, string>();

    constructor(skeletons: Thug1Skeletons, peds: Thug1Peds, models: Thug1Models) {
        this.skeletons = skeletons;
        this.peds = peds;
        this.models = models;
    }

    // Whether the node is a THUG1 ped on a skeleton of THUG1's other than its people's.
    isAnimal(node: Struct): boolean {
        const skeleton = node.get("SkeletonName");
        return (
            skeleton instanceof Name &&
            this.skeletons.files.has(skeleton.value) &&
            !this.skeletons.people.has(skeleton.value)
        );
    }

    // THUG1's node as its own animal (see the top), or null: not an animal, or its model / skeleton / set doesn't
    // convert (the reason in failures).
    animal(node: Struct): Animal | null {
        if (!this.isAnimal(node)) return null;
        const skeleton = (node.get("SkeletonName") as Name).value;
        const set = node.get("AnimName");
        const model = node.get("model");
        const key = `${skeleton}|${set instanceof Name ? set.value : 0}|${String(model).toLowerCase()}`;
        if (!this.made.has(key)) this.made.set(key, this.make(skeleton, set, model));
        return this.made.get(key)!;
    }

    private make(skeleton: number, setValue: qb.QbValue | undefined, model: qb.QbValue | undefined): Animal | null {
        const label = `${this.skeletons.text(skeleton)} / ${setValue instanceof Name ? this.peds.text(setValue.value) : "-"} / ${String(model)}`;
        const fail = (why: string): null => {
            this.failures.set(label, why);
            return null;
        };
        const set = setValue instanceof Name ? this.peds.sets.get(setValue.value) : undefined;
        if (set === undefined) return fail("its AnimName isn't one of THUG1's animation sets");
        if (!set.anims.some(([, f]) => this.peds.hasAnim(f)))
            return fail("none of its set's animations is in THUG1's archives");
        if (typeof model !== "string" || model === "") return fail("no model");
        const ours = this.skeletons.bring(skeleton);
        if (ours === null) return fail("its skeleton isn't in THUG1's archives");
        const mesh = this.models.bring(model, skeleton, MODELS);
        if (mesh === null)
            return fail(
                `its model doesn't convert: ${this.models.failures.get(`${MODELS}\\${model.toLowerCase().replaceAll("/", "\\")}`) ?? "?"}`,
            );
        for (const [, f] of set.anims) if (this.peds.hasAnim(f)) this.peds.ourFile(f);
        return {
            skeleton: ours,
            anims: `animload_${PREFIX}${set.name.replace(/^animload_/i, "").replace(/[^A-Za-z0-9_]/g, "_")}`,
            model: mesh,
            set: setValue instanceof Name ? setValue.value : 0,
        };
    }

    // The animations an animal can play (its set's names).
    anims(animal: Animal): Set<number> {
        const set = this.peds.sets.get(animal.set);
        return new Set((set?.anims ?? []).filter(([, f]) => this.peds.hasAnim(f)).map(([d]) => d));
    }

    // The set's script (NeverScript): the set's animations under the skeleton's name.
    script(animal: Animal): string {
        const set = this.peds.sets.get(animal.set)!;
        const lines = [`    SetReferenceChecksum ${animal.skeleton}`];
        for (const [desc, f] of set.anims) {
            if (!this.peds.hasAnim(f)) continue;
            const file = this.peds.ourFile(f).replaceAll("\\", "\\\\");
            lines.push(`    LoadAnim name="${file}" descChecksum=${qb.nameText(desc, this.peds.names)}`);
        }
        lines.push("    SetReferenceChecksum 0");
        return `script ${animal.anims} {\n${lines.join("\n")}\n}\n`;
    }
}
