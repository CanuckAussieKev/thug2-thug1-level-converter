// NOT ORIGINAL - THUG1's own sound files for the sounds its levels' scripts load that THUG2 hasn't (round THUG1ALL, D-52
// of the port decisions draft): San Diego's fountains, lights and pump room, Moscow's cannon, bell and turret, Hawaii's
// helicopter, the School II lamp post... One rule: a `LoadSound "<path>"` of a converted level's .qb naming a file
// THUG2's Data\sounds hasn't is THUG1's Data\sounds\<path>.snd, wherever THUG1 has it. The files are THUG2's format
// already (RIFF / WAVE, 16-bit PCM - as THUG2's own .snd): copied as they are to <staging>\sounds\<path>.snd, where
// make_menu_level puts them in the data overlay's sounds folder (ported_levels.installFiles) - the game reads
// data\sounds\<path>.snd. Before, THUG2 loaded nothing for them and the scripts played silence (LoadSound kept since
// round TPPASS2).

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";
import { decodeLatin1 } from "thug2-level-converter-core/lib/text.ts";

const LOAD_SOUND = qb.checksum("LoadSound");

// The sound files a compiled .qb's LoadSound statements name ("SD\\SD_FountainLoop01"), in order, once each.
export function loadedSounds(data: Uint8Array): string[] {
    const toks = [...qb.tokens(data, true)];
    const out = new Set<string>();
    for (let i = 0; i + 1 < toks.length; i++) {
        const [, t, p] = toks[i]!;
        const [, t2, p2] = toks[i + 1]!;
        if (t === 0x16 && p.readUInt32LE(0) === LOAD_SOUND && t2 === 0x1b)
            out.add(decodeLatin1(qb.rstripNul(p2)).replaceAll("/", "\\"));
    }
    return [...out];
}

export class Thug1Sounds {
    private readonly thug1: string; // THUG1's Data\sounds
    private readonly thug2: string; // THUG2's Data\sounds
    private readonly brought = new Map<string, string>(); // our path (lower) -> THUG1's file
    readonly missing = new Map<string, string[]>(); // a sound neither game has -> the levels loading it

    constructor(thug1Data: string, thug2Data: string) {
        this.thug1 = path.join(thug1Data, "sounds");
        this.thug2 = path.join(thug2Data, "sounds");
    }

    private find(root: string, rel: string): string | null {
        return findCaseless(root, ...`${rel}.snd`.split("\\"));
    }

    // The sounds the level's .qb loads that THUG2 hasn't: THUG1's brought (once). Returns how many it loads that THUG2
    // hasn't, and of them how many THUG1 has.
    bring(level: string, data: Uint8Array): [number, number] {
        let missing = 0;
        let found = 0;
        for (const rel of loadedSounds(data)) {
            if (this.find(this.thug2, rel) !== null) continue;
            missing += 1;
            const file = this.find(this.thug1, rel);
            if (file === null) {
                this.missing.set(rel, [...(this.missing.get(rel) ?? []), level]);
                continue;
            }
            found += 1;
            this.brought.set(rel.toLowerCase(), file);
        }
        return [missing, found];
    }

    // The sounds brought so far into <staging>\sounds\. Returns a report line.
    write(staging: string): string {
        let bytes = 0;
        for (const [rel, file] of [...this.brought].sort()) {
            const target = path.join(staging, "sounds", ...`${rel}.snd`.split("\\"));
            fs.mkdirSync(path.dirname(target), { recursive: true });
            fs.copyFileSync(file, target);
            bytes += fs.statSync(file).size;
        }
        const missing = [...this.missing].map(([rel, levels]) => `${rel} (${levels.join(", ")})`).join("; ");
        return (
            `THUG1's own sounds (THUG2 hasn't them): ${this.brought.size} (${(bytes / 1048576).toFixed(1)} MB); ` +
            `in neither game: ${this.missing.size}${missing ? ` (${missing})` : ""}`
        );
    }
}
