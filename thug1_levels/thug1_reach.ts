// NOT ORIGINAL - the reachability audit of the converted THUG1 levels (round REACH2; core level_port/reach.ts): each level
// as THUG1 has it - its archives' .qb files (<code>.qb, _scripts.qb, _sfx.qb) and qb.pre's script files, from its
// Levels.qb structure's names (load_script, setup_script, startup_script, goals_script...), its story chapters' tables
// in chapter_info.qb (each chapter of the level: its stages' completion scripts, times of day and goals - the story's
// scripts no node runs: round T1BRING2), the nodes created at start, the engine's (restarts, rails), with THUG1's
// prefix rule (THUG2's: the parts before each '_' and the closing digits) - against the convert's output (free skate
// and career). A finding is a thing THUG1 reaches that the port doesn't, listed with its mechanism; the gate holds the
// counts to thug1_reach_allow.json.
//
//     node thug1_levels/thug1_reach.ts --staging <convert output> [--thug2 <THUG2>] [--source <THUG1>]
//         [--engine <engine_started_scripts.json>] [--tsv <file>] [--leftovers <file>] [--gate] [--write-allow] [level ...]

import * as fs from "node:fs";
import * as path from "node:path";
import { KEEP_CLASSES } from "thug2-level-converter-core/level_port/nodes.ts";
import { thug2Rule } from "thug2-level-converter-core/level_port/prefix_rule.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import {
    defaultAliases,
    defaultReason,
    type Finding,
    type FindingKind,
    type Root,
} from "thug2-level-converter-core/level_port/reach.ts";
import {
    type AuditLevel,
    auditLevels,
    parseReachArgs,
    portSides,
    reportAudit,
    type SourceFile,
    sourceSide,
    stagingLevels,
    structRoots,
} from "thug2-level-converter-core/level_port/reach_load.ts";
import { isMain, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { resolveInstall } from "thug2-level-converter-core/lib/install.ts";

export const ALLOW_FILE = path.join(import.meta.dirname, "thug1_reach_allow.json");
export const CAREER_ID = "thug1";

const prePath = (thug1: string, name: string): string | null => {
    const folder = path.join(resolveInstall(thug1, "thug1"), "Data", "pre");
    const entry = fs.readdirSync(folder).find((e) => e.toLowerCase() === name.toLowerCase());
    return entry === undefined ? null : path.join(folder, entry);
};

const isQb = (n: string): boolean => n.toLowerCase().endsWith(".qb");
const label = (n: string): string => path.win32.basename(n.replaceAll("/", "\\")).toLowerCase();

// The story's roots of a level (chapter_info.qb): for each chapter whose CHAPTER_LEVELS entry loads it, the names in
// that chapter's CHAPTER_COMPLETION_SCRIPTS, STAGE_TOD_SETTINGS and CHAPTER_GOALS.
export function storyRoots(chapterInfo: qb.QbFile, code: string): Root[] {
    const levels = chapterInfo.get("CHAPTER_LEVELS");
    if (!Array.isArray(levels)) return [];
    const load = qb.checksum(`load_${code}`);
    const out: Root[] = [];
    levels.forEach((entry, i) => {
        const c = entry instanceof qb.Struct ? entry.get("checksum") : undefined;
        if (!(c instanceof qb.Name) || c.value !== load) return;
        for (const table of ["CHAPTER_COMPLETION_SCRIPTS", "STAGE_TOD_SETTINGS", "CHAPTER_GOALS"]) {
            const t = chapterInfo.get(table);
            const row = Array.isArray(t) ? t[i] : undefined;
            if (row !== undefined) out.push(...structRoots(row, `chapter_info.qb ${table}[${i}]`));
        }
    });
    return out;
}

// (round TRIGGERONLY) The level's TriggerScripts list (every TriggerScript its node array names): THUG1's engine never
// reads it - its PC exe holds neither the name nor its checksum (0x40F3A3C4), in code or data. A script only it names is
// THUG1's leftover - brought all the same (the list too), its absence a finding.
export const TRIGGER_SCRIPTS: Root = {
    key: qb.checksum("TriggerScripts"),
    why: "the level's TriggerScripts list (THUG1's engine never reads it)",
};

// The levels of a staging to audit: its levels.json entries with a THUG1 folder (the level's code) - made one at a time
// (each holds qb.pre's 232 files' definitions: all of them at once run out of memory).
export function* auditInputs(
    staging: string,
    thug1: string,
    thug2: string,
    engine: Root[],
    only: readonly string[] = [],
): Generator<AuditLevel> {
    const qbPre = prePath(thug1, "qb.pre");
    if (qbPre === null) throw new Error(`${thug1}: no Data\\pre\\qb.pre`);
    const game: SourceFile[] = [...prx.entries(qbPre, isQb)].map(([n, data]) => ({ data, label: label(n) }));
    const levelsQb = prx.find(qbPre, "scripts\\game\\levels.qb");
    const structs = new Map<string, qb.QbValue>();
    if (levelsQb !== null) {
        for (const [, v] of new qb.QbFile(levelsQb, "levels.qb", true).globals) {
            const level = v instanceof qb.Struct ? v.get("level") : undefined;
            if (typeof level === "string" && !structs.has(level.toLowerCase())) structs.set(level.toLowerCase(), v);
        }
    }
    const chapterData = prx.find(qbPre, "scripts\\game\\menu\\chapter_info.qb");
    const chapterInfo = chapterData === null ? null : new qb.QbFile(chapterData, "chapter_info.qb", true);
    for (const [level, entry] of stagingLevels(staging)) {
        if (only.length && !only.includes(level)) continue;
        const code = typeof entry.folder === "string" ? entry.folder : null;
        if (code === null) continue;
        const prefix = `levels\\${code}\\`.toLowerCase();
        const own: SourceFile[] = [];
        for (const archive of [`${code}scn.pre`, `${code}col.pre`, `${code}.pre`]) {
            const file = prePath(thug1, archive);
            if (file === null) continue;
            for (const [n, data] of prx.entries(
                file,
                (x) => isQb(x) && x.toLowerCase().replaceAll("/", "\\").startsWith(prefix),
            ))
                if (!own.some((f) => f.label === label(n))) own.push({ data, label: label(n) });
        }
        const main = own.find((f) => f.label === `${code.toLowerCase()}.qb`);
        if (main === undefined) continue;
        const ownLabels = new Set(own.map((f) => f.label));
        const array = new qb.QbFile(main.data, main.label, true).get("NodeArray");
        const struct = structs.get(code.toLowerCase());
        const entries: Root[] = [
            ...(struct !== undefined ? structRoots(struct, "Levels.qb level structure") : []),
            ...(chapterInfo !== null ? storyRoots(chapterInfo, code) : []),
        ];
        yield {
            source: sourceSide({
                game: "thug1",
                level,
                files: [...own, ...game],
                weights: true,
                nodeArray: Array.isArray(array) ? array : [],
                entries,
                rule: thug2Rule([]),
                keptLists: [TRIGGER_SCRIPTS],
                thug2,
                own: (l) => ownLabels.has(l),
            }),
            ports: portSides({ staging, level, thug2, career: CAREER_ID, engine, keptLists: [TRIGGER_SCRIPTS] }),
            levelFile: (l) => ownLabels.has(l),
        };
    }
}

// The mechanism of a finding, where the default's (by class / file) isn't one.
export function mechanism(f: Finding): string | null {
    const cls = f.what.split("/")[0] ?? "";
    if (f.kind === "lost node" && KEEP_CLASSES.has(cls)) return `${cls}: a kept class, this node not brought`;
    return null;
}

export const reasonOf = (kind: FindingKind, mech: string): string => defaultReason(kind, mech, "thug1");

// (THUG1's story career copies its scripts under the career's prefix, thug1_<name>)
export const aliases = defaultAliases("thug1");

export function main(argv: readonly string[] = process.argv.slice(2)): number {
    const a = parseReachArgs("thug1_levels/thug1_reach.ts", argv);
    const levels: string[] = [];
    const each = function* (): Generator<AuditLevel> {
        for (const l of auditInputs(a.staging, a.source ?? "C:\\Games\\THUG1", a.thug2, a.engine, a.levels)) {
            levels.push(l.source.level);
            yield l;
        }
    };
    const result = auditLevels(each(), { aliases, mechanism: (f) => mechanism(f) });
    return reportAudit(a, result, levels, ALLOW_FILE, reasonOf);
}

if (isMain(import.meta.url)) await runMain(() => main());
