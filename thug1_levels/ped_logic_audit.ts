// NOT ORIGINAL - (round T1NJWALK) THUG1's people and the ped logic states its scripts ask for, read from THUG1's own
// data (C:\Games\THUG1, read only: Data\pre\qb.pre and each level's <LV>.pre).
//
// THUG1's ped scripts (sk4_PedScripts.qb SK4_PedScript, sk4_PedTalking.qb, Sk5_PedScripts.qb, Sk5_PedSkater.qb,
// sk4_PedCollision.qb, Sk4_PedAnim.qb) set a ped's logic state by name alone - `Ped_SetLogicState generic` - and THUG1's
// engine moves the ped by that name each frame (generic: along its path; generic_skater: skating; lip_trick; any other:
// not at all). THUG2's ped logic looks a state up in its script tables (Ped_StateLogic_Table...), where THUG1's names
// aren't; the THUG1 career runs THUG1's own ped scripts, so its walkers cycled their walk in place (the engine's
// PedestrianBrainModule::set_source_logic_state, round T1NJWALK). This lists:
//   - every Ped_SetLogicState in THUG1's scripts and the state it names (the engine's class);
//   - per level, THUG1's people (Pedestrian nodes) by what their trigger script starts: THUG1's generic ped
//     (Ped_InitAI / CPF_PedGeneric / sk3_pedscript / SK4_PedScript) as a walker (logic state generic), a stander
//     (stand: generic_standing) or a skater (skater: generic_skater); or a script of the level's own (no generic ped);
//     or none - and how many walkers name a walking animation set (WalkAnims= ...: free skate's Anim_Types rewrite, which
//     the career translates again: thug1_career.ts freeSkateRewritesPeds).
//
//   node thug1_levels/ped_logic_audit.ts [levels...] [--thug1 C:\Games\THUG1] [--json out]

import * as path from "node:path";
import * as levelNodes from "thug2-level-converter-core/level_port/nodes.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { isMain, parseCli, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { jsonText } from "thug2-level-converter-core/lib/json.ts";
import { hex8, writeText } from "thug2-level-converter-core/lib/text.ts";
import { LEVELS, prePath } from "./thug1_levels.ts";
import { WALK_KEYS } from "./thug1_port.ts";

const USAGE = "node thug1_levels/ped_logic_audit.ts [levels...] [--thug1 C:\\Games\\THUG1] [--json out]";

const NAME = 0x16;
const SET_LOGIC_STATE = checksum("Ped_SetLogicState");
// THUG1's generic ped's entry scripts (sk4_PedScripts.qb: CPF_PedGeneric and sk3_pedscript pass their parameters on)
const GENERIC_ENTRIES = new Set(["Ped_InitAI", "CPF_PedGeneric", "sk3_pedscript", "SK4_PedScript"].map(checksum));
const SKATER = checksum("skater");
const STAND = checksum("stand");
const PEDESTRIAN = checksum("Pedestrian");
const NODE_ARRAY = checksum("NodeArray");

export type PedKind = "walker" | "stander" | "skater" | "own script" | "no script";

export interface LevelPeds {
    level: string;
    peds: number;
    kinds: Record<PedKind, number>;
    walkersWithAnimSet: number; // walkers whose Ped_InitAI names WalkAnims= / Walking_Anims= / Walk_Anims=
}

export interface Audit {
    states: Record<string, number>; // Ped_SetLogicState's state -> calls in THUG1's scripts
    levels: LevelPeds[];
}

const nameOf = (names: ReadonlyMap<number, string>, value: number): string => names.get(value) ?? `#${hex8(value)}`;

// The generic ped's start in a trigger script's statements: its kind and whether it names a walking animation set.
export function genericStart(lines: readonly qb.Statement[]): { kind: PedKind; animSet: boolean } | null {
    for (const line of lines) {
        const at = line.findIndex(([t, p]) => t === NAME && GENERIC_ENTRIES.has(p.readUInt32LE(0)));
        if (at < 0) continue;
        const rest = line.slice(at + 1);
        const flags = new Set(
            rest.filter(([t], k) => t === NAME && rest[k + 1]?.[0] !== 0x07).map(([, p]) => p.readUInt32LE(0)),
        );
        const animSet = rest.some(
            ([t, p], k) => t === NAME && WALK_KEYS.has(p.readUInt32LE(0)) && rest[k + 1]?.[0] === 0x07,
        );
        const kind: PedKind = flags.has(SKATER) ? "skater" : flags.has(STAND) ? "stander" : "walker";
        return { kind, animSet };
    }
    return null;
}

// A qb file, or null when THUG2's reader can't read it (THUG1's debugger scripts: a token it doesn't know) - listed.
export const unread: string[] = [];
function readQb(data: Buffer, file: string): qb.QbFile | null {
    try {
        return new qb.QbFile(data, file, true);
    } catch (e) {
        unread.push(`${file}: ${e instanceof Error ? e.message : String(e)}`);
        return null;
    }
}

export function audit(thug1: string, codes: readonly string[]): Audit {
    const qbPre = prePath({ thug1 }, "qb.pre");
    if (qbPre === null) throw new Error(`${thug1}: THUG1's Data\\pre\\qb.pre not found`);
    const states: Record<string, number> = {};
    const shared = new Map<number, qb.Statement[]>();
    const names = new Map<number, string>();
    for (const [file, data] of prx.entries(qbPre, (n) => n.toLowerCase().endsWith(".qb"))) {
        const q = readQb(data, file);
        if (q === null) continue;
        for (const [k, v] of q.names) if (!names.has(k)) names.set(k, v);
        for (const [script, lines] of q.scripts) {
            if (!shared.has(script)) shared.set(script, lines);
            for (const line of lines) {
                line.forEach(([t, p], k) => {
                    if (t !== NAME || p.readUInt32LE(0) !== SET_LOGIC_STATE) return;
                    const next = line[k + 1];
                    const state = next !== undefined && next[0] === NAME ? next[1].readUInt32LE(0) : null;
                    // (a register_checksums list isn't a call: only a statement that starts with the command)
                    if (k !== 0 || state === null) return;
                    const text = nameOf(names, state);
                    states[text] = (states[text] ?? 0) + 1;
                });
            }
        }
    }
    const levels: LevelPeds[] = [];
    for (const code of codes) {
        const pre = prePath({ thug1 }, `${code}.pre`);
        if (pre === null) continue;
        const scripts = new Map(shared);
        let nodes: qb.QbValue[] = [];
        const globals = new Map<number, qb.QbValue>();
        for (const [file, data] of prx.entries(pre, (n) => n.toLowerCase().endsWith(".qb"))) {
            const q = readQb(data, file);
            if (q === null) continue;
            for (const [k, v] of q.names) if (!names.has(k)) names.set(k, v);
            for (const [k, v] of q.scripts) scripts.set(k, v);
            for (const [key, value] of q.globals) {
                globals.set(key.value, value);
                if (Array.isArray(value) && key.value === NODE_ARRAY) nodes = value; // (THUG1 calls every level's NodeArray)
            }
        }
        const kinds: Record<PedKind, number> = { walker: 0, stander: 0, skater: 0, "own script": 0, "no script": 0 };
        let peds = 0;
        let walkersWithAnimSet = 0;
        // (THUG1's nodes name the parts they share - ncomp_Pedestrian_1090 - as THUG2's do)
        for (const n of levelNodes.expandIncludes(nodes, globals)) {
            if (!(n instanceof Struct)) continue;
            const cls = n.get("Class");
            if (!(cls instanceof Name) || cls.value !== PEDESTRIAN) continue;
            peds++;
            const trigger = n.get("TriggerScript");
            const lines = trigger instanceof Name ? scripts.get(trigger.value) : undefined;
            if (lines === undefined) {
                kinds["no script"]++;
                continue;
            }
            const start = genericStart(lines);
            if (start === null) {
                kinds["own script"]++;
                continue;
            }
            kinds[start.kind]++;
            if (start.kind === "walker" && start.animSet) walkersWithAnimSet++;
        }
        levels.push({ level: code, peds, kinds, walkersWithAnimSet });
    }
    return { states, levels };
}

async function main(argv = process.argv.slice(2)): Promise<number> {
    const parsed = parseCli(USAGE, {
        args: [...argv],
        options: { thug1: { type: "string", default: "C:\\Games\\THUG1" }, json: { type: "string" } },
        allowPositionals: true,
        strict: true,
    });
    const codes = parsed.positionals.length ? parsed.positionals : LEVELS.map(([code]) => code);
    const result = audit(parsed.values.thug1, codes);
    const stateText = Object.entries(result.states)
        .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
        .map(([s, c]) => `${s} x${c}`)
        .join(", ");
    print(`THUG1's Ped_SetLogicState calls by state: ${stateText}`);
    if (unread.length) print(`(not read: ${unread.join("; ")})`);
    const total: Record<PedKind, number> = { walker: 0, stander: 0, skater: 0, "own script": 0, "no script": 0 };
    let peds = 0;
    let animSets = 0;
    for (const l of result.levels) {
        if (!l.peds) continue;
        peds += l.peds;
        animSets += l.walkersWithAnimSet;
        for (const k of Object.keys(total) as PedKind[]) total[k] += l.kinds[k];
        const parts = (Object.keys(l.kinds) as PedKind[]).filter((k) => l.kinds[k]).map((k) => `${k} ${l.kinds[k]}`);
        print(
            `  ${l.level}: ${l.peds} people - ${parts.join(", ")}; walkers with a walking animation set ${l.walkersWithAnimSet}`,
        );
    }
    const parts = (Object.keys(total) as PedKind[]).map((k) => `${k} ${total[k]}`);
    print(`all levels: ${peds} people - ${parts.join(", ")}; walkers with a walking animation set ${animSets}`);
    if (parsed.values.json) writeText(path.resolve(parsed.values.json), jsonText(result));
    return 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
