// NOT ORIGINAL - converts Tony Hawk's Underground (PC) levels to THUG2's formats so that THUG2 can load and play them
// (see README.md). Nothing of either game is stored in the repo: the files are made from the user's own copies.
//
//   node thug1_levels/thug1_levels.ts selfcheck [--thug2 C:\Games\THUG2] [--thug1 C:\Games\THUG1]
//   node thug1_levels/thug1_levels.ts convert [levels...] [--thug2 ...] [--thug1 ...] [--out <folder>]
//        [--compat thugpro|none] [--legacy-names] [--thugpro <THUGPRO's install>] [--no-thugpro-new] [--no-port-changes]
//        [--thug2-peds]
//   then: node tools/pipeline/menu_level/make_menu_level.ts   (installs them into the data overlay, with level select signs)
//
// convert reads <thug1>\Game\Data\pre (the level archives <LV>scn.pre, <LV>col.pre, <LV>.pre and qb.pre's Levels.qb)
// and writes <thug2>\thug2-decomp-thug1\ (not read by the game): levels\<name>\<name>.scn.xbx / .tex.xbx / .col.xbx /
// .qb (the node array; <name>: levelName - nj, hh, thug1_sc...), the skies (scene and textures) the same way, and
// levels.json (what
// make_menu_level.ts adds to Levels.qb and the level select: thug2-level-converter-core/level_port/ported_levels.ts).
//
// The THUG2 formats, the geometry conversion, the node arrays and the installing are shared with thug2-thps4-level-converter/thps4_levels
// (thug2-level-converter-core/level_port); this folder has THUG1's own formats (thug1.ts) and its levels.

import { spawnSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { FormatError } from "thug2-level-converter-core/level_port/binio.ts";
import * as careerSource from "thug2-level-converter-core/level_port/career_source.ts";
import * as common from "thug2-level-converter-core/level_port/common.ts";
import * as dropAudit from "thug2-level-converter-core/level_port/drop_audit.ts";
import * as geometry from "thug2-level-converter-core/level_port/geometry.ts";
import * as modeLayers from "thug2-level-converter-core/level_port/mode_layers.ts";
import * as nodes from "thug2-level-converter-core/level_port/nodes.ts";
import * as portedLevels from "thug2-level-converter-core/level_port/ported_levels.ts";
import * as proximHide from "thug2-level-converter-core/level_port/proxim_hide.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptCheck from "thug2-level-converter-core/level_port/script_check.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import * as staging from "thug2-level-converter-core/level_port/staging.ts";
import * as tex from "thug2-level-converter-core/level_port/tex.ts";
import * as thug2Col from "thug2-level-converter-core/level_port/thug2_col.ts";
import * as thug2Scene from "thug2-level-converter-core/level_port/thug2_scene.ts";
import { exitWith, isMain, print, runMain } from "thug2-level-converter-core/lib/cli.ts";
import { parseConverterArgs } from "thug2-level-converter-core/lib/converter_args.ts";
import { resolveInstall } from "thug2-level-converter-core/lib/install.ts";
import { requireNs } from "thug2-level-converter-core/lib/neverscript.ts";
import { hex8, valueText } from "thug2-level-converter-core/lib/text.ts";
import * as handEdits from "thug2-thugpro-compat/hand_edits.ts";
import * as netScope from "thug2-thugpro-compat/net_scope.ts";
import * as compat from "thug2-thugpro-compat/profile.ts";
import * as thugproGoals from "thug2-thugpro-compat/thugpro_goals.ts";
import * as thugproKills from "thug2-thugpro-compat/thugpro_kills.ts";
import { type CarUnlocks, carCreators, carsCreatedFrom, carUnlocks } from "./drivable_cars.ts";
import { applyTextEdits, DRIVING_EDITS } from "./driving.ts";
import * as portChanges from "./port_changes.ts";
import * as thug1 from "./thug1.ts";
import * as thug1Cameras from "./thug1_cameras.ts";
import * as thug1Career from "./thug1_career.ts";
import * as thug1Cutscenes from "./thug1_cutscenes.ts";
import * as thug1Music from "./thug1_music.ts";
import * as thug1NewStory from "./thug1_new_story.ts";
import * as thug1Particles from "./thug1_particle_textures.ts";
import * as thug1Port from "./thug1_port.ts";
import * as thug1Prefixes from "./thug1_prefixes.ts";
import { Thug1Sounds } from "./thug1_sounds.ts";
import * as thug1Streams from "./thug1_streams.ts";
import { type Side, type SpawnEdits, thugproSide } from "./thugpro_edits.ts";
import * as thugproNew from "./thugpro_new.ts";

export const STAGING = "thug2-decomp-thug1";

// THUG1's levels: code (the archives' and Levels.qb's name), the level select's sign text, where it is, a THUG2
// level select sign that suits it, the sign's level number (unique: THPS4's levels use 19-31; none has career
// records), and whether `convert` makes it by default. Read by the level select (levels.json carries the same).
export type LevelInfo = readonly [string, string, string, string, number, boolean];
// biome-ignore format: a table
export const LEVELS: readonly LevelInfo[] = [
    // code            sign text                 location                         icon               num  default
    ["NJ",            "NEW JERSEY",             "New Jersey, USA",               "sign_philly",      40, true],
    ["NY",            "MANHATTAN",              "Manhattan, New York, USA",      "sign_boston",      41, true],
    ["FL",            "TAMPA",                  "Tampa, Florida, USA",           "sign_neworleans",  42, true],
    ["SD",            "SAN DIEGO",              "San Diego, California, USA",    "sign_la",          43, true],
    ["HI",            "HAWAII",                 "Hawaii, USA",                   "sign_australia",   44, true],
    ["VC",            "VANCOUVER",              "Vancouver, Canada",             "sign_canada",      45, true],
    ["SJ",            "SLAM CITY JAM",          "Vancouver, Canada",             "sign_canada",      46, true],
    ["RU",            "MOSCOW",                 "Moscow, Russia",                "sign_berlin",      47, true],
    ["SE",            "HOTTER THAN HELL",       "Hell (secret level)",           "sign_secret1",     48, true],
    ["SC",            "OLD SCHOOL",             "Miami, Florida, USA (THPS1)",   "sign_school",      49, true],
    ["DJ",            "OLD DOWNHILL JAM",       "Phoenix, Arizona, USA (THPS1)", "sign_jam",         50, true],
    ["PH",            "OLD PHILLY",             "Philadelphia, USA (THPS2)",     "sign_philly",      51, true],
    ["VN",            "OLD VENICE",             "Venice Beach, California, USA (THPS2)", "sign_la",  52, true],
    ["HN",            "OLD HANGAR",             "Mullet Falls, Montana, USA (THPS2)", "sign_airport", 53, true],
    ["SC2",           "SCHOOL II",              "Southern California, USA (THPS2)", "sign_school",  54, true],
    ["NJ_Skateshop",  "NJ SKATE SHOP",          "New Jersey, USA",               "sign_training",    55, true],
    ["skateshop",     "SKATE SHOP",             "THUG1's front end skate shop (THPS4's)", "sign_training", 56, false],
    ["CAS_BEDROOM",   "BEDROOM",                "Create-a-skater bedroom",       "sign_training",    57, true],
    ["TestLevel",     "TEST LEVEL",             "The developers' test level",    "sign_training",    58, false],
];
export const BY_CODE: ReadonlyMap<string, LevelInfo> = new Map(LEVELS.map((info) => [info[0].toLowerCase(), info]));

// THUG1's collision face flags in THUG2: the same meanings up to 0x1000 - 0x80 included: THUG1's skater camera, as
// THUG2's, passes through faces with 0x80 (its probe ignores 0x90: 0x0044C808 push 0 / 0x0044C80E push 0x90 before
// the set-ignore call in THUG1's exe), so every THUG1 level's bit is copied as it is. That holds for the levels THUG1
// took over from THPS3 / THPS4 too (DJ, PH, SC, the skate shop), although they carry 0x80 on the solid world (DJ 6,596
// of 7,120 faces, PH 8,596 of 10,120, SC 10,692 of 13,114): THUG1's camera passes through those faces in THUG1 itself,
// and a port plays as THUG1 does (round FIX B2 - the earlier converters inverted these four levels' bit, which made
// their camera unlike THUG1's on 25,884 + 4,470 faces). Above: THUG1 sets 0x2000 on every face (476,641 of 476,641) - in
// THUG2 it means "not taggable" (THUG2's own levels: 6,555 faces, mostly walls), which would make all of a THUG1 level
// untaggable: dropped. 0x4000 (8,397) and 0x8000 (69,189) do nothing in THUG2 (below) and are kept as THUG1 has them:
// THUGPRO's ports keep exactly those bits and drop 0x2000 (round TPMATCH-THUG1: 11 levels, 384,000 of their faces
// compared by index - every face's flags equal THUG1's with 0x2000 cleared, bar the hand edits, TP-37).
// THUG2's own bits above 0x1000: 0x2000 is "not taggable" - the graffiti feelers
// ignore 0x1000 | 0x2000 (SetIgnore(0x3000, 0) at 0x0051DF71 / 0x0051E74B); 0x4000 and 0x8000 (on 4,535 / 40,513 of
// THUG2's own faces - the park editor's shells, most levels) have no reader in THUG2's code: no feeler's ignore masks
// (SetIgnore's callers: 0x10, 0x810, 0x90, 0x3000, require 0x20 / 0x50) and no test of those bits in the face flags
// anywhere in the exe (every test / and with 0x4000 / 0x8000 is of other fields: CCollObj +0x08, pads, piece flags).
export const FACE_KEEP = 0xdfff;

export function faceFlags(flags: number): number {
    return flags & FACE_KEEP;
}

interface Args {
    command: string;
    levels: string[];
    thug2: string;
    thug1: string;
    out: string | undefined;
    ns: string;
    static: boolean;
    extra: string[];
    compat: string;
    legacyNames: boolean;
    thugpro: string; // THUGPRO's install (TPN-THUG1-1 ... TPN-THUG1-4 read from it)
    noThugproNew: boolean;
    noPortChanges: boolean;
    thug2Peds: boolean; // THUG2's people on THUG1's peds' places (as before thug1_peds.ts)
    // (round THUG1CAREER) THUG1's story as a ported career (thug1_career.ts) - --no-career leaves it out; with a profile
    // the career's levels are THUG1's as they are (D-144: the same levels converted again with --compat none -
    // careerSource.careerFromSource), --no-career-source leaves that out
    noCareer: boolean;
    careerSource: boolean;
    // (--one-view: the profile's conversion alone, no network variants - what core level_port/mode_layers.ts compares)
    oneView: boolean;
    careerLevelNames: string | null; // (the source conversion's: the profile whose level names it keeps)
    argv: string[];
}

// --- level names (online: the load script's checksum is the level) ---------------------------------------------------
//
// A network game's change-level message (0x46) and start info (0x33) carry only the load script's checksum; the other
// side runs the script of that checksum. So a level is named as THUG1 itself names it - its Levels.qb structure's
// level= when its load script is Load_<level> (Load_NJ, Load_hn...) - which is also what THUGPRO's own ports of them
// load (thugpro_compare.ts checks it). A THUG1 name THUG2 already uses (SE, SC, DJ, PH, TestLevel: THUG2's own load
// scripts) and a level THUG1's Levels.qb doesn't load by its own name (NJ_Skateshop, the front end's skateshop,
// CAS_BEDROOM) keep the thug1_ prefix: Levels.qb would otherwise replace THUG2's own level. What THUGPRO chose beyond
// that (Hotter Than Hell as hh: THUG1's SE is THUG2's SE) is in the compatibility profile
// thug2-thugpro-compat/thugpro/thug1_levels.json (TP-30...; --compat none leaves it out). --legacy-names: thug1_<code> for
// every level, as this converter named them before.
export const COMPAT = {
    levelNames: new Map<string, string>(),
    spawns: new Map<string, SpawnEdits>(),
    edits: new Map<string, handEdits.LevelEdits>(), // (TP-32 ... TP-39: hand_edits.ts, by level code in lower case)
    // (TPN-THUG1-1 ... TPN-THUG1-4: what is new in THUGPRO - thugpro_new.ts; by level code in lower case)
    new: new Map<string, thugproNew.NewLevel>(),
    // (our own changes - port_changes.ts: read whatever the profile)
    portChanges: portChanges.load(),
    // (TP-73: THUGPRO's goal scripts - thug2-thugpro-compat/thugpro_goals.ts; the install, once cmdConvert opened it)
    goals: { enabled: false, engineOnly: new Set<number>() } as thugproGoals.GoalSettings,
    goalsInstall: null as thugproGoals.ThugproScripts | null,
    // (TP-80: the scripts THUGPRO's brought scripts call - thugpro_goals.thugproCallees; the install, once cmdConvert
    // opened it)
    calleesInstall: null as thugproGoals.ThugproScripts | null,
    killZones: false, // (TP-76: THUGPRO's kill zones - thug2-thugpro-compat/thugpro_kills.ts)
    // (TP-77: the nodes whose TriggerScript THUGPRO's port took off, by level code in lower case - netTriggersOff)
    netTriggersOff: new Map<string, string[]>(),
};

// TP-77 (thug2-thugpro-compat/thugpro/thug1_levels.json net_trigger_scripts_off): the nodes THUGPRO's port gives no
// TriggerScript - THUG1's goal triggers: rails, gap and teleport surfaces, goal objects - run nothing in a network game,
// as THUGPRO's, and THUG1's script elsewhere. The node array's text (before nodes.shareNodeFields) gets
// `TriggerScript=thug2decomp_net_<node>` on each, and that script: `if InNetGame { } else { <THUG1's script> <...> }`
// (the caller's parameters passed on). A node whose script is a kill zone is left to TP-76 (thugpro_kills.ts); a node
// the level hasn't, or without a TriggerScript, is skipped. Returns the text and the nodes changed.
export function netTriggersOff(
    text: string,
    off: readonly string[],
    kills: ReadonlyMap<number, string>,
): { text: string; nodes: number } {
    if (!off.length) return { text, nodes: 0 };
    const wanted = new Map(off.map((n) => [qb.checksum(n), n]));
    const scripts: string[] = [];
    const out = text.replace(/\{[^{}]*\}/g, (node) => {
        const name = /\bName=(#?\w+)/.exec(node);
        const own = name ? wanted.get(nodes.nameValue(name[1]!)) : undefined;
        const script = /\bTriggerScript=(#?\w+)/.exec(node);
        if (own === undefined || !script || kills.has(nodes.nameValue(script[1]!))) return node;
        const dispatcher = `thug2decomp_net_${own}`;
        scripts.push(
            `script ${dispatcher} {\n    if InNetGame {\n    } else {\n        ${script[1]} <...> \n    }\n}\n`,
        );
        return node.replace(script[0], `TriggerScript=${dispatcher}`);
    });
    return { text: scripts.length ? `${out}\n${scripts.join("")}` : out, nodes: scripts.length };
}

// The compatibility profile's THUG1 data (thug2-thugpro-compat/profile.ts): "thugpro" (the default) or "none". thugproNew: false
// leaves the profile's thugpro_new out (--no-thugpro-new); ownChanges: false switches our own changes that aren't
// required off (--no-port-changes).
function compatLevelNames(profile: ReturnType<typeof compat.load>): Map<string, string> {
    return new Map(
        Object.entries(profile.section("thug1_levels", "level_names")).map(([k, v]) => [k.toLowerCase(), String(v)]),
    );
}

export function setCompat(name: string, thugproNew_ = true, ownChanges = true): void {
    const profile = compat.load(name);
    COMPAT.new = new Map();
    if (thugproNew_) {
        const refs = (profile.section("thug1_levels", "thugpro_new").levels ?? {}) as Record<
            string,
            thugproNew.LevelRef
        >;
        COMPAT.new = thugproNew.fromSection(compat.thugproNew(profile, "thug1_levels"), refs);
    }
    COMPAT.portChanges = portChanges.load(ownChanges);
    COMPAT.goals = thugproGoals.goalSettings(profile.file("thug1_levels"));
    COMPAT.killZones = thugproKills.killSettings(profile.file("thug1_levels")).enabled;
    COMPAT.levelNames = compatLevelNames(profile);
    COMPAT.spawns = new Map(
        Object.entries(profile.section("thug1_levels", "spawns")).map(([k, v]) => [k.toLowerCase(), v as SpawnEdits]),
    );
    COMPAT.netTriggersOff = new Map(
        Object.entries(profile.section("thug1_levels", "net_trigger_scripts_off"))
            .filter(([k]) => !k.startsWith("_"))
            .map(([k, v]) => [k.toLowerCase(), v as string[]]),
    );
    COMPAT.edits = new Map();
    for (const [section] of handEdits.SECTIONS) {
        for (const [code, data] of Object.entries(profile.section("thug1_levels", section))) {
            const level = COMPAT.edits.get(code.toLowerCase()) ?? {};
            (level as Record<string, unknown>)[section] = data;
            COMPAT.edits.set(code.toLowerCase(), level);
        }
    }
    // (free skate - profile "free-skate", round NETSCOPE: of the node edits the restarts')
    if (compat.restartsOnly(profile)) for (const level of COMPAT.edits.values()) level.restartsOnly = true;
    applyOverrides();
}

// Our own changes that take THUGPRO's entries back for THUG1's own data (port_changes.overrides - PC-THUG1-21 VC <-> SJ
// as THUG1 has it; PC-THUG1-22's drivable cars take theirs back by rule: keepsTheWay): those thugpro_new entries and TP-34 nodes left out. An
// override naming nothing that's there (with the section loaded) is an error: the data and the register disagree.
function applyOverrides(): void {
    for (const o of portChanges.overrides(COMPAT.portChanges, "thugpro_new")) {
        const level = COMPAT.new.get(o.level.toLowerCase());
        if (level === undefined) continue; // (--no-thugpro-new / --compat none)
        const kept = level.entries.filter((e) => e.target.toLowerCase() !== o.name.toLowerCase());
        if (kept.length === level.entries.length)
            throw new FormatError(`port_changes: override of thugpro_new ${o.level} ${o.name}: no such entry`);
        level.entries = kept;
    }
    for (const o of portChanges.overrides(COMPAT.portChanges, "created_at_start")) {
        const level = COMPAT.edits.get(o.level.toLowerCase());
        const created = level?.created_at_start;
        if (level === undefined || created === undefined) continue; // (--compat none)
        const without = (list: string[] | undefined): string[] | undefined =>
            list?.filter((n) => n.toLowerCase() !== o.name.toLowerCase());
        const on = without(created.on);
        const off = without(created.off);
        if ((on?.length ?? 0) + (off?.length ?? 0) === (created.on?.length ?? 0) + (created.off?.length ?? 0))
            throw new FormatError(`port_changes: override of TP-34 ${o.level} ${o.name}: not in its on / off`);
        level.created_at_start = { ...(on ? { on } : {}), ...(off ? { off } : {}) };
    }
}

// --- TP-31: THUGPRO's network spawns (thug2-thugpro-compat/thugpro/thug1_levels.json "spawns") ------------------------------
//
// THUG2 starts player n at the n-th Multiplayer restart of the node array and respawns at one of the first 8 (Skate
// 0x00566100 -> GetRestartNode 0x0046B790; CSkater::MoveToRandomRestart 0x00580830: Rnd(8)), so for both sides to
// spawn alike the spawn restarts (Multiplayer / Horse / CTF / Team) need the same places, types and order. THUGPRO
// moved, re-typed and renamed a few of THUG1's (and reordered VC's); TP-31 (approved by the user 2026-10-20 - the
// fairness of a competitive start) makes ours the same. The data is extracted from THUGPRO's install by
// `thugpro_compare.ts --extract-thugpro` (thugpro_edits.spawnEdits); the nodes keep our form. A level with an entry
// keeps THUG1's own node order (no Player1-first swap: 0x00566100 looks restarts up by type - Multiplayer, else Player1), and
// its spawns are then put in THUGPRO's order (`order`). Returns a report line.

const NET_SPAWN_TYPES = nodes.NET_RESTART_TYPES;

function nodeText(v: qb.QbValue | undefined, names: ReadonlyMap<number, string>): string {
    return v instanceof Name ? (names.get(v.value) ?? hex8(v.value)) : "";
}

function spawnTypes(n: Struct, names: ReadonlyMap<number, string>): string[] {
    const types = n.get("restart_types");
    return Array.isArray(types) ? types.map((t) => nodeText(t, names)) : [];
}

function isSpawnNode(n: Struct, names: ReadonlyMap<number, string>): boolean {
    return (
        nodes.classOf(n, names) === "restart" && spawnTypes(n, names).some((t) => NET_SPAWN_TYPES.has(t.toLowerCase()))
    );
}

const nameEntry = (names: Map<number, string>, text: string): Name => {
    const value = qb.checksum(text);
    if (!names.has(value)) names.set(value, text);
    return new Name(value);
};

export function applySpawns(converted: Struct[], names: Map<number, string>, edits: SpawnEdits, code: string): string {
    const byName = new Map<string, Struct>();
    for (const n of converted) byName.set(nodeText(n.get("Name"), names).toLowerCase(), n);
    const node = (name: string): Struct => {
        const n = byName.get(name.toLowerCase());
        if (n === undefined) throw new FormatError(`${code}: TP-31 names ${name}, not a node of the level`);
        return n;
    };
    const done: string[] = [];
    for (const [name, place] of Object.entries(edits.moved ?? {})) {
        const n = node(name);
        n.set("Pos", new qb.Vector("vector", place.pos));
        n.set("Angles", new qb.Vector("vector", place.angles));
        done.push(`${name} moved`);
    }
    for (const [name, types] of Object.entries(edits.types ?? {})) {
        node(name).set(
            "restart_types",
            types.map((t) => nameEntry(names, t)),
        );
        done.push(`${name} [${types.join(" ")}]`);
    }
    for (const name of edits.removed ?? []) {
        const n = node(name);
        n.set(
            "restart_types",
            spawnTypes(n, names)
                .filter((t) => !NET_SPAWN_TYPES.has(t.toLowerCase()))
                .map((t) => nameEntry(names, t)),
        );
        done.push(`${name} no spawn`);
    }
    for (const [old, now] of Object.entries(edits.renamed ?? {})) {
        node(old).set("Name", nameEntry(names, now));
        done.push(`${old} -> ${now}`);
    }
    if (edits.added?.length)
        throw new FormatError(`${code}: TP-31 adds spawns - not handled (none in THUGPRO's today)`);
    if (edits.order !== undefined) {
        // (the spawns' slots in the array, refilled in THUGPRO's order; every node's Links follow)
        const slots = converted.flatMap((n, i) => (isSpawnNode(n, names) ? [i] : []));
        const wanted = edits.order.map((name) => converted.indexOf(node(name)));
        const sorted = [...wanted].sort((a, b) => a - b);
        if (sorted.join(",") !== slots.join(",")) {
            throw new FormatError(`${code}: TP-31's spawn order names other restarts than the level's spawns`);
        }
        const moveTo = new Map(wanted.map((from, k) => [from, slots[k]!] as const)); // old index -> new
        const before = [...converted];
        for (const [from, to] of moveTo) converted[to] = before[from]!;
        const links = qb.checksum("Links");
        for (const n of converted) {
            n.entries = n.entries.map(([k, v]) => [
                k,
                k !== null && k.value === links && Array.isArray(v)
                    ? v.map((x) => (typeof x === "number" && moveTo.has(x) ? moveTo.get(x)! : x))
                    : v,
            ]);
        }
        if (wanted.some((from, k) => from !== slots[k])) done.push(`spawn order as THUGPRO's (${slots.length})`);
    }
    return `  TP-31 spawns: ${done.length ? done.join(", ") : "THUG1's order kept"}`;
}

// A renamed spawn still named by a script would lose its target: refused.
export function checkRenamed(
    edits: SpawnEdits | undefined,
    scripts: ReadonlyMap<number, Uint8Array>,
    code: string,
): void {
    for (const old of Object.keys(edits?.renamed ?? {})) {
        const bytes = Buffer.alloc(4);
        bytes.writeUInt32LE(qb.checksum(old));
        for (const body of scripts.values()) {
            if (Buffer.from(body).includes(bytes))
                throw new FormatError(`${code}: TP-31 renames ${old}, a script names it`);
        }
    }
}

setCompat("thugpro"); // (the default, also for the tools that import this one: thugpro_compare, migrate_layouts)

// The checksums of THUG2's own load scripts (its Levels.qb, Data\pre\qb_scripts.prx).
export function thug2LoadScripts(thug2: string): Set<number> {
    const data = prx.find(path.join(thug2, "Data", "pre", "qb_scripts.prx"), "scripts\\game\\levels.qb");
    if (data === null) throw new TypeError(`${thug2}: no scripts\\game\\levels.qb in qb_scripts.prx`);
    return new Set(new qb.QbFile(data, "Levels.qb", true).scripts.keys());
}

// THUG1's own name for the level: its level structure's level= when the structure's load script is Load_<level>.
export function ownName(struct: Struct | undefined): string | null {
    const level = struct?.get("level");
    const load = struct?.get("load_script");
    if (typeof level !== "string" || !(load instanceof Name) || load.value !== qb.checksum(`Load_${level}`))
        return null;
    return level.toLowerCase();
}

// The level's THUG2 name (its folder and files, Load_<name> / Level_<name>, <name>_NodeArray).
// Whether a THUG1 node has AbsentInNetGames: a change to it shows only outside net games.
export function absentInNetGames(node: Struct): boolean {
    return node.entries.some(([k, v]) => k === null && v instanceof Name && v.value === ABSENT_IN_NET_GAMES);
}
const ABSENT_IN_NET_GAMES = qb.checksum("AbsentInNetGames");
const CREATED_AT_START = qb.checksum("CreatedAtStart");

// (round THUG1ALL) THUGPRO's value changes (TP-35) without those to nodes absent in net games that it leaves absent:
// THUGPRO is a source only for net games (the user, 2026-12-13), and such a change shows only outside them - the node
// stays THUG1's own there (New Jersey's two dogs, which THUGPRO made model-less game objects). (round ROCKETARM) And
// so its CreatedAtStart changes (TP-34: New Jersey's skitch node, the levels' secret tapes and old-school icons...) and
// its moves (TP-32) of such nodes. Returns the edits and the nodes left as THUG1 has them ("TP-n node").
export function notOutsideNetGames(
    edits: handEdits.LevelEdits,
    array: readonly qb.QbValue[],
): [handEdits.LevelEdits, string[]] {
    const absent = new Set<number>();
    for (const n of array) {
        const name = n instanceof Struct ? n.get("Name") : undefined;
        if (n instanceof Struct && name instanceof Name && absentInNetGames(n)) absent.add(name.value);
    }
    const present = new Set((edits.net_presence?.present ?? []).map(handEdits.checksumOf));
    const madeAbsent = new Set((edits.net_presence?.absent ?? []).map(handEdits.checksumOf));
    const netAbsent = (node: string): boolean => {
        const key = handEdits.checksumOf(node);
        return (absent.has(key) && !present.has(key)) || madeAbsent.has(key);
    };
    const left: string[] = [];
    const out: handEdits.LevelEdits = { ...edits };
    if (edits.node_values !== undefined) {
        const kept: Record<string, Record<string, handEdits.Json>> = {};
        for (const [node, change] of Object.entries(edits.node_values)) {
            if (netAbsent(node) && !("-AbsentInNetGames" in change)) left.push(`TP-35 ${node}`);
            else kept[node] = change;
        }
        out.node_values = kept;
    }
    if (edits.created_at_start !== undefined) {
        const keep = (list: string[] | undefined): string[] | undefined => {
            if (list === undefined) return undefined;
            for (const node of list) if (netAbsent(node)) left.push(`TP-34 ${node}`);
            return list.filter((node) => !netAbsent(node));
        };
        const on = keep(edits.created_at_start.on);
        const off = keep(edits.created_at_start.off);
        out.created_at_start = { ...(on ? { on } : {}), ...(off ? { off } : {}) };
    }
    if (edits.moved_nodes !== undefined) {
        const kept: Record<string, handEdits.Placement> = {};
        for (const [node, place] of Object.entries(edits.moved_nodes)) {
            if (netAbsent(node)) left.push(`TP-32 ${node}`);
            else kept[node] = place;
        }
        out.moved_nodes = kept;
    }
    return [out, left];
}

export function levelName(
    code: string,
    struct: Struct | undefined,
    thug2Loads: ReadonlySet<number>,
    legacy = false,
): string {
    const prefixed = `thug1_${code.toLowerCase()}`;
    if (legacy) return prefixed;
    const chosen = COMPAT.levelNames.get(code.toLowerCase());
    if (chosen !== undefined) return chosen;
    const own = ownName(struct);
    if (own === null || thug2Loads.has(qb.checksum(`Load_${own}`))) return prefixed;
    return own;
}

// The sky's THUG2 name: the level's name + what follows the level's code in THUG1's (SE_Sky -> hh_sky), else
// thug1_<sky>.
export function skyName(code: string, name: string, skyCode: string): string {
    if (skyCode.toLowerCase().startsWith(code.toLowerCase())) return name + skyCode.slice(code.length).toLowerCase();
    return `thug1_${skyCode.toLowerCase()}`;
}

// Every level's THUG2 name ({code in lower case: name}) for the tools that look at converted levels.
export function levelNames(thug1: string, thug2: string, legacy = false): Map<string, string> {
    const structs = levelStructs({ thug1 });
    const loads = thug2LoadScripts(thug2);
    return new Map(
        LEVELS.map(([code]) => [code.toLowerCase(), levelName(code, structs.get(code.toLowerCase()), loads, legacy)]),
    );
}

export function prePath(args: { thug1: string }, name: string): string | null {
    const file = path.join(resolveInstall(args.thug1, "thug1"), "Data", "pre", name);
    if (fs.existsSync(file)) return file;
    const folder = path.win32.dirname(file);
    for (const entry of fs.readdirSync(folder)) {
        if (entry.toLowerCase() === name.toLowerCase()) return path.join(folder, entry);
    }
    return null;
}

export type Files = Map<string, Buffer>;

export function levelFiles(args: { thug1: string }, code: string): Files {
    // The level's files from its archives: {name in lower case: data} for levels\<code>\* and levels\<code>_sky\*
    // (scene, textures, collision, qb).
    const files: Files = new Map();
    const prefix = `levels\\${code}\\`.toLowerCase();
    const skyPrefix = `levels\\${code}_sky\\`.toLowerCase();
    const wanted = (name: string): boolean => {
        const low = name.toLowerCase().replaceAll("/", "\\");
        return low.startsWith(prefix) || low.startsWith(skyPrefix);
    };
    for (const archive of [`${code}scn.pre`, `${code}col.pre`, `${code}.pre`]) {
        const file = prePath(args, archive);
        if (!file) continue;
        for (const [name, data] of prx.entries(file, wanted)) files.set(name.toLowerCase().replaceAll("/", "\\"), data);
    }
    return files;
}

// THUG1's Levels.qb (in qb.pre).
export function levelsQb(args: { thug1: string }): qb.QbFile {
    const data = prx.find(prePath(args, "qb.pre")!, "scripts\\game\\levels.qb");
    if (data === null) throw new TypeError("qb.pre: scripts\\game\\levels.qb not found");
    return new qb.QbFile(data, "Levels.qb", true);
}

export function levelStructs(args: { thug1: string }, q: qb.QbFile = levelsQb(args)): Map<string, Struct> {
    // THUG1's Levels.qb (in qb.pre): its level structures by their level= name.
    const found = new Map<string, Struct>();
    for (const [, value] of q.globals) {
        if (value instanceof Struct) {
            const level = value.get("level");
            if (typeof level === "string" && !found.has(level.toLowerCase())) found.set(level.toLowerCase(), value);
        }
    }
    return found;
}

function need(files: Files, key: string): Buffer {
    const data = files.get(key);
    if (data === undefined) throw new RangeError(`KeyError: '${key}'`);
    return data;
}

const baseOf = (code: string): string => `levels\\${code.toLowerCase()}\\${code.toLowerCase()}`;

export function sceneSectors(files: Files, code: string): Set<number> {
    // The checksums of the sectors the converted scene has (geometry.convertScene leaves the skinned ones out).
    const base = baseOf(code);
    const scene1 = thug1.readScene(need(files, `${base}.scn.xbx`), `${base}.scn.xbx`);
    return new Set(
        scene1.sectors.filter((s) => !(s.flags & thug2Scene.SEC_WEIGHTS || s.bone !== -1)).map((s) => s.checksum),
    );
}

export function convertGeometry(
    files: Files,
    code: string,
    outDir: string,
    outName: string,
    report: string[],
    keepTriggers: ((checksum: number) => boolean) | null = null,
): void {
    // The scene, textures and (for a level, not a sky) collision of levels\<code>\<code>.*.
    const base = baseOf(code);
    const warnings: string[] = [];
    if (!files.has(`${base}.scn.xbx`) || !files.has(`${base}.tex.xbx`)) {
        throw new FormatError(`${code}: no scene / textures in the archives`);
    }
    const scene1 = thug1.readScene(need(files, `${base}.scn.xbx`), `${base}.scn.xbx`);
    const scene = geometry.convertScene(scene1, warnings, scene1.materials);
    const textures = tex.readTex(need(files, `${base}.tex.xbx`), `${base}.tex.xbx`);
    const [converted] = tex.toThug2Textures(textures);
    let col = null;
    let editReport: string[] = [];
    if (keepTriggers !== null) {
        if (!files.has(`${base}.col.xbx`)) throw new FormatError(`${code}: no collision in the archives`);
        const col1 = thug1.readCol(need(files, `${base}.col.xbx`), `${base}.col.xbx`);
        col = thug1.toThug2Col(col1, keepTriggers, faceFlags, base);
        // (TP-37 ... TP-39: THUGPRO's collision edits - hand_edits.ts)
        const edits = COMPAT.edits.get(code.toLowerCase());
        if (edits !== undefined) [col, editReport] = handEdits.applyColEdits(col, edits, code);
    }
    common.writeLevel(outDir, outName, scene, textures, col);
    common.reportLevel(report, outName, scene, textures, col, warnings, converted);
    report.push(...editReport);
}

export interface LevelNodes {
    triggers: Set<number>; // the checksums of the nodes whose collision keeps its trigger faces
    starts: Map<string, string>; // the level structure's startup_script / setup_script kept
    recheck: (levelDir: string) => string[];
    career: thug1Career.CareerLevel | null; // (round THUG1CAREER) the level's career, written as <name>_career.qb
}

// What is new in THUGPRO for one level (TPN-THUG1-2 ... TPN-THUG1-4, thugpro_new.ts): its entries, THUGPRO's side of the level (its
// node array and level scripts, read from the install) and whether a model could be had.
export interface NewContext {
    level: thugproNew.NewLevel;
    side: Side;
    install: thugproNew.Install;
    modelOk: (model: string) => boolean;
}

// Every node name of the level, THUGPRO's and ours (a script naming one we haven't is refused).
function levelNodesOf(side: Side, converted: readonly Struct[]): Set<number> {
    const out = new Set<number>();
    for (const n of [...side.nodes, ...converted]) {
        const v = n.get("Name");
        if (v instanceof Name) out.add(v.value);
    }
    return out;
}

// TPN-THUG1-3's scripts for one level: the added ones that can run (decided before the node array is written: a node whose
// added trigger script can't loses it), the set / emptied ones (applied to the compiled .qb), the report.
interface NewScripts {
    adds: Map<number, Buffer>;
    // (set / remove: THUGPRO's in network games only, THUG1's outside them - applyNewScripts)
    later: { e: thugproNew.NewEntry; name: number; code: Buffer }[];
    levelNodes: Set<number>;
    report: string[];
}

// (scripts the converter writes itself: thug1_port.levelScriptsNs, nodes.loadTerrainNs)
const GENERATED = ["LoadTerrain", "LoadAllParticleTextures", "load_level_anims"].map(qb.checksum);

// The nodes a THUGPRO script may name: our converted level's, but not geometry the scene has no sector for (Create /
// Kill / Visible of one reads through a null - as script_port's undrawn).
function nodeNamesOf(
    converted: readonly Struct[],
    sectors: ReadonlySet<number>,
    names: ReadonlyMap<number, string>,
): Set<number> {
    const out = new Set<number>();
    for (const n of converted) {
        const v = n.get("Name");
        if (v instanceof Name && (nodes.classOf(n, names) !== "levelgeometry" || sectors.has(v.value)))
            out.add(v.value);
    }
    return out;
}

// The geometry nodes nodeNamesOf leaves out (no scene sector): a THUGPRO script may still Create / Kill them
// (thugproNew.scriptCheck). Read from the nodes' own fields: the converted nodes aren't shared yet (nodes.shareNodeFields
// runs last, on the written .qb).
function undrawnOf(
    converted: readonly Struct[],
    sectors: ReadonlySet<number>,
    names: ReadonlyMap<number, string>,
): Set<number> {
    const out = new Set<number>();
    for (const n of converted) {
        const v = n.get("Name");
        if (v instanceof Name && nodes.classOf(n, names) === "levelgeometry" && !sectors.has(v.value)) out.add(v.value);
    }
    return out;
}

function prepareNewScripts(
    tpNew: NewContext,
    port: thug1Port.Thug1Port,
    converted: Struct[],
    scripts: ReadonlyMap<number, Buffer>,
    kills: ReadonlyMap<number, string>,
    names: Map<number, string>,
    sectors: ReadonlySet<number>,
    cars: CarUnlocks | null = null,
): NewScripts {
    const out: NewScripts = { adds: new Map(), later: [], report: [], levelNodes: levelNodesOf(tpNew.side, converted) };
    const files = new Map<string, Map<number, Buffer>>();
    const addEntries = new Map<number, thugproNew.NewEntry>();
    for (const e of tpNew.level.entries) {
        if (e.kind !== "script") continue;
        const name = handEdits.checksumOf(e.target);
        if (port.peds !== null && name === qb.checksum("load_level_anims")) {
            // (THUGPRO's loads its people's THPS6_human animations; ours loads THUG1's own people's - thug1_peds.ts)
            out.report.push(
                `  THUGPRO new, left out: ${e.id} ${e.op} ${e.target}: ours loads THUG1's own people's animations`,
            );
            continue;
        }
        const key = `${e.archive ?? tpNew.level.archive}|${e.file}`.toLowerCase();
        let raw = files.get(key);
        if (raw === undefined) {
            const data = tpNew.install.read(tpNew.level, e);
            if (typeof data === "string") {
                out.report.push(`  THUGPRO new, left out: ${e.id} ${e.op} ${e.target}: ${data}`);
                continue;
            }
            raw = thugproNew.rawScripts(data);
            for (const [k, v] of new qb.QbFile(data, e.file ?? "", true).names) if (!names.has(k)) names.set(k, v);
            files.set(key, raw);
        }
        const code = raw.get(name);
        if (code === undefined || thugproNew.crc(code) !== e.crc32) {
            const why = code === undefined ? `not in THUGPRO's ${e.file}` : "THUGPRO's script differs (checksum)";
            out.report.push(`  THUGPRO new, left out: ${e.id} ${e.op} ${e.target}: ${why}`);
            continue;
        }
        if (e.op === "add" && cars !== null && cars.scripts.has(name) && !keepsTheWay(code, name, cars)) {
            out.report.push(
                `  THUGPRO new, left out: ${e.id} ${e.op} ${e.target}: on a drivable car's way, THUGPRO's leaves the car out (PC-THUG1-22)`,
            );
            continue;
        }
        if (e.op === "add") {
            out.adds.set(name, code);
            addEntries.set(name, e);
        } else out.later.push({ e, name, code });
    }
    for (const [k, v] of tpNew.side.names) if (!names.has(k)) names.set(k, v);
    // (the added scripts that can run in THUG2 here: until none is refused, as one may call another)
    const base = [...scripts.keys(), ...kills.keys(), ...GENERATED];
    const nodeNames = nodeNamesOf(converted, sectors, names);
    const undrawn = undrawnOf(converted, sectors, names);
    let refused = true;
    while (refused) {
        refused = false;
        for (const [s, code] of out.adds) {
            const why = thugproNew.scriptCheck(code, {
                thug2: port.thug2,
                defined: new Set([...base, ...out.adds.keys()]),
                nodeNames,
                undrawn,
                levelNodes: levelNodesOf(tpNew.side, converted),
                names,
            });
            if (why === null) continue;
            out.adds.delete(s);
            out.report.push(`  THUGPRO new, left out: TPN-THUG1-3 add ${addEntries.get(s)!.target}: ${why}`);
            refused = true;
        }
    }
    // (a node of the level running an added script that couldn't be added: its TriggerScript taken off)
    for (const n of converted) {
        const t = n.get("TriggerScript");
        if (t instanceof Name && addEntries.has(t.value) && !out.adds.has(t.value)) n.remove("TriggerScript");
    }
    return out;
}

// (PC-THUG1-22, round BATCH11) TP-34's CreatedAtStart taken off a drivable car (Hotter Than Hell's baja, there from the
// start in THUG1) taken back: the car stays THUG1's.
function keepCarsAtStart(
    edits: handEdits.LevelEdits | undefined,
    cars: CarUnlocks | null,
    report: string[],
): handEdits.LevelEdits | undefined {
    const off = edits?.created_at_start?.off;
    if (edits === undefined || off === undefined || !cars?.cars.length) return edits;
    const isCar = new Set(cars.cars);
    const kept = off.filter((n) => !isCar.has(handEdits.checksumOf(n)));
    if (kept.length === off.length) return edits;
    const back = off.filter((n) => isCar.has(handEdits.checksumOf(n)));
    report.push(
        `TP-34 taken back, a drivable car's (PC-THUG1-22): ${back.join(", ")} created at start as THUG1 has it`,
    );
    return { ...edits, created_at_start: { ...edits.created_at_start, off: kept } };
}

// (PC-THUG1-22, round BATCH11) Whether THUGPRO's form of a script on a drivable car's way (drivable_cars.ts: one that
// creates a car or makes it drivable, or names one that does) still leads to the car: it names a car or another script
// on the way. THUGPRO emptied or cut several (Hawaii's HI_startup / HI_Driveable_Car, New Jersey's NJ_startup /
// NJ_PostStartupSpawnScript, Vancouver's VC_startup and the leaf blower's and limo's trigger scripts): THUG1's is kept.
function keepsTheWay(code: Buffer, name: number, cars: CarUnlocks): boolean {
    const isCar = new Set(cars.cars);
    for (const [, t, payload] of qb.tokens(code, true)) {
        if (t !== 0x16) continue;
        const v = payload.readUInt32LE(0);
        if (v !== name && (isCar.has(v) || cars.scripts.has(v))) return true;
    }
    return false;
}

// TPN-THUG1-3 on the compiled .qb: added scripts are added; THUGPRO's set (and emptied) scripts are THUGPRO's in network
// games only - <name> becomes a dispatcher running THUGPRO_<name> in a network game, THUG1_<name> (THUG1's own)
// elsewhere. Outside network games THUGPRO is no source (the user, 2026-12-13); before round SCRIPTDIFF only the
// scripts on a drivable car's way were split (round BATCH12) and THUGPRO's replaced THUG1's other 600 in every mode.
function applyNewScripts(
    s: NewScripts,
    data: Buffer,
    port: thug1Port.Thug1Port,
    converted: readonly Struct[],
    names: Map<number, string>,
    sectors: ReadonlySet<number>,
    scope: (code: Buffer) => Buffer = (code) => code, // (round PORTGAP 4: THUG1's globals by their declared names)
): [Buffer, string[], Map<number, Buffer>] {
    const defined = new Set(new qb.QbFile(data, "qb", true).scripts.keys());
    const replaced = new Map<number, Buffer>();
    const brought = new Map<number, Buffer>(); // (THUGPRO's scripts as written: TP-80 follows what they call)
    const lines: string[] = [];
    const counts = { add: 0, set: 0, remove: 0 };
    const nodeNames = nodeNamesOf(converted, sectors, names);
    const undrawn = undrawnOf(converted, sectors, names);
    const ours = thugproNew.rawScripts(data);
    for (const { e, name, code } of s.later) {
        if (!defined.has(name)) {
            lines.push(
                `  THUGPRO new: ${e.id} ${e.op} ${e.target}: ERROR - our level has no such script (not applied)`,
            );
            continue;
        }
        if (e.op === "set") {
            const why = thugproNew.scriptCheck(code, {
                thug2: port.thug2,
                defined: new Set([...defined, ...s.adds.keys()]),
                nodeNames,
                undrawn,
                levelNodes: s.levelNodes,
                names,
            });
            if (why !== null) {
                lines.push(`  THUGPRO new, left out: ${e.id} set ${e.target}: ${why}`);
                continue;
            }
        }
        const theirs = e.op === "remove" ? thugproNew.emptyScript(name) : code;
        const split = netSplit(name, ours.get(name)!, scope(theirs), names);
        for (const [k, v] of split) replaced.set(k, v);
        if (e.op === "set") {
            const thugproName = qb.checksum(`THUGPRO_${qb.nameText(name, names)}`);
            brought.set(thugproName, split.get(thugproName)!);
        }
        counts[e.op] += 1;
    }
    for (const [name, code] of s.adds) {
        if (defined.has(name)) {
            lines.push(`  THUGPRO new: TPN-THUG1-3 add ${qb.nameText(name, names)}: ERROR - our level has it already`);
            continue;
        }
        replaced.set(name, scope(code));
        brought.set(name, code);
        counts.add += 1;
    }
    const out = thugproNew.spliceScripts(data, replaced, (d, m) => scriptPort.appendScripts(d, m, names));
    lines.push(
        `  TPN-THUG1-3 THUGPRO's scripts: ${counts.add} added, ${counts.set} set, ${counts.remove} emptied ` +
            "(set and emptied in network games only: THUG1's outside them)",
    );
    return [out, lines, brought];
}

// TP-80 for a TPN-THUG1-4 file (THUGPRO's <level>_thugpro.qb, brought whole): what its scripts and values call that
// neither THUG2, the level's .qb nor the file defines, THUGPRO's - its level's files, thugpro_qb.prx - appended to the
// file (it has the file's scope: wherever the file loads). The file's bytes otherwise as THUGPRO's.
function thugproFileCallees(
    data: Buffer,
    key: string,
    levelQb: string,
    port: thug1Port.Thug1Port,
    names: Map<number, string>,
    report: string[],
    ns: string,
    sources: readonly Definitions[] = [], // (TP-80's fallback: THUG1's own files)
): Buffer {
    if (COMPAT.calleesInstall === null) return data;
    const file = new qb.QbFile(data, "thugpro", true);
    const level = fs.existsSync(levelQb) ? new qb.QbFile(fs.readFileSync(levelQb), "qb", true) : null;
    const nodeNames = new Set<number>();
    for (const [k, v] of level?.globals ?? []) {
        if (!Array.isArray(v) || !(level?.names.get(k.value) ?? "").toLowerCase().endsWith("_nodearray")) continue;
        for (const n of v)
            if (n instanceof Struct && n.get("Name") instanceof Name) nodeNames.add((n.get("Name") as Name).value);
    }
    const c = thugproGoals.thugproCallees({
        thugpro: COMPAT.calleesInstall,
        key,
        thug2: port.thug2,
        ours: {
            scripts: new Set([...(level?.scripts.keys() ?? []), ...file.scripts.keys()]),
            nodes: nodeNames,
            globals: new Set([...(level?.globals ?? []), ...file.globals].map(([k]) => k.value)),
        },
        brought: thugproNew.rawScripts(data),
        values: file.globals.map(([, v]) => v),
        engineOnly: COMPAT.goals.engineOnly,
        sourceDefines: thug1Defines(sources),
    });
    if (c === null) return data;
    report.push(...thugproGoals.calleesReport(`THUGPRO's ${key}_thugpro.qb (TPN-THUG1-4)`, c));
    const have = new Set([
        ...(level?.scripts.keys() ?? []),
        ...(level?.globals ?? []).map(([k]) => k.value),
        ...file.scripts.keys(),
        ...file.globals.map(([k]) => k.value),
    ]);
    const [sourceNs, sourceBrought] = sourceGlobalsNs(c, have, sources, names);
    for (const v of sourceBrought) have.add(v);
    report.push(...sourceNotBrought(c, have, `${key}_thugpro.qb`));
    const globalsNs = c.globalsNs + sourceNs;
    for (const [k, v] of c.names) if (!names.has(k)) names.set(k, v);
    const items = new Map<number, Uint8Array>(c.scripts);
    if (globalsNs) {
        // (the values compiled on their own - NeverScript -, their items put in the file with the scripts)
        const tmp = `${levelQb}.tp80.qb`;
        common.nsCompile(ns, globalsNs, tmp);
        const compiled = fs.readFileSync(tmp);
        fs.rmSync(tmp);
        let end = compiled.length - 1;
        for (const [off, t] of qb.tokens(compiled, true)) {
            if (t === 0x2b || t === 0x00) {
                end = off;
                break;
            }
        }
        items.set(0, compiled.subarray(0, end));
    }
    return items.size ? scriptPort.appendScripts(data, items, new Map([...c.names, ...names])) : data;
}

// THUGPRO's version of a THUG1 script in network games only: THUG1's kept as THUG1_<name>, THUGPRO's as
// THUGPRO_<name>, and <name> runs the one of the game mode (thug2-thugpro-compat net_scope.ts). `ours` / `theirs` compiled
// scripts.
export function netSplit(name: number, ours: Buffer, theirs: Buffer, names: Map<number, string>): Map<number, Buffer> {
    return netScope.netSplit(name, ours, theirs, names, "THUG1");
}

// TP-80's fallback (round TPCALLEES 2): what THUG1's own files define - the level's and THUG1's shared files - for a
// name THUGPRO's brought scripts call or use and THUGPRO defines nowhere (thugproCallees `fromSource`). A global whose
// value names nothing (a number, a string) is brought as THUG1 has it (sourceGlobalsNs - Hawaii's TOD_ENABLED, THUG1's
// timeofday.qb, which THUGPRO's HH_LoadingSounds changes); this converter brings THUG1's scripts from its node roots
// before THUGPRO's are known, so a script (or a value naming others) not brought already is reported as an error (none
// so far: NJ_Goal_Race2_GotThere, edmsg and THUGPRO_AutoKick are defined by no THUG1 file either).
interface Definitions {
    scripts: ReadonlyMap<number, unknown>;
    globals: ReadonlyMap<number, qb.QbValue>;
}

function thug1Defines(sources: readonly Definitions[]): (v: number) => "script" | "global" | null {
    return (v) =>
        sources.some((x) => x.scripts.has(v)) ? "script" : sources.some((x) => x.globals.has(v)) ? "global" : null;
}

// A compiled .qb's scripts and globals as thug1Defines reads them.
function definitions(q: qb.QbFile): Definitions {
    return { scripts: q.scripts, globals: new Map(q.globals.map(([k, v]) => [k.value, v])) };
}

function sourceNotBrought(c: thugproGoals.Callees, ours: ReadonlySet<number>, what: string): string[] {
    return [...c.fromSource.keys()]
        .filter((v) => !ours.has(v))
        .map((v) => `  TP-80 ${what}: ERROR - ${c.text(v)} is THUG1's own (THUGPRO defines it nowhere), not brought`);
}

// The fallback's globals the scope hasn't, as THUG1 has them (NeverScript), when their value names nothing; returns
// the text and the names brought.
export function sourceGlobalsNs(
    c: thugproGoals.Callees,
    ours: ReadonlySet<number>,
    sources: readonly Definitions[],
    names: ReadonlyMap<number, string>,
): [string, number[]] {
    const lines: string[] = [];
    const brought: number[] = [];
    for (const v of c.fromSource.keys()) {
        if (ours.has(v)) continue;
        const value = sources.find((x) => x.globals.has(v))?.globals.get(v);
        if (value === undefined || value instanceof Name || value instanceof Struct || Array.isArray(value)) continue;
        lines.push(`${c.text(v)} = ${qb.toNs(value, names)}\n`);
        brought.push(v);
    }
    return [lines.join(""), brought];
}

export function convertLevelNodes(
    files: Files,
    code: string,
    name: string,
    ns: string,
    outDir: string,
    report: string[],
    port: thug1Port.Thug1Port | null = null,
    struct: Struct | undefined = undefined,
    sectorsIn: Set<number> | null = null,
    tpNew: NewContext | null = null,
    careerPre: string | null = null, // (round THUG1CAREER) THUG1's qb.pre: the level's career is made from it
    careerLoads: ReadonlyMap<number, string> = new Map(), // (round T1STORY) thug1_career.ts CareerInput.loads
    careerCuts: CareerCutscenes | null = null, // (round T1CUT) the cutscenes' paths and callees
): LevelNodes {
    const pc = COMPAT.portChanges;
    // sectorsIn: the converted scene's sector checksums (sceneSectors).
    const sectors = sectorsIn ?? sceneSectors(files, code);
    // The node array: kept nodes and kill zones (THUG2's SK3_KillSkater) as <name>.qb; with a port
    // (thug1_port.Thug1Port) also the level's peds, vehicles, objects, particles and its scripts (thug1_port.ts).
    // Returns the checksums of the nodes whose collision keeps its trigger faces, and the level structure's
    // startup_script / setup_script kept ({key: name}).
    const base = baseOf(code);
    if (!files.has(`${base}.qb`)) throw new FormatError(`${code}: no ${base}.qb`);
    const q = new qb.QbFile(need(files, `${base}.qb`), `${base}.qb`, true);
    const scriptQbs = [q];
    if (files.has(`${base}_scripts.qb`)) {
        scriptQbs.push(new qb.QbFile(need(files, `${base}_scripts.qb`), `${base}_scripts.qb`, true));
    }
    const names = new Map<number, string>();
    for (const f of [...scriptQbs].reverse()) for (const [k, v] of f.names) names.set(k, v);
    const nodeArray = q.get("NodeArray");
    if (!Array.isArray(nodeArray)) throw new FormatError(`${base}: no NodeArray`);
    const array = nodes.expandIncludes(nodeArray, new Map(q.globals.map(([k, v]) => [k.value, v])));
    const levelSources =
        port === null
            ? []
            : [".qb", "_scripts.qb", "_sfx.qb"]
                  .filter((suffix) => files.has(base + suffix))
                  .map((suffix) => new scriptPort.Source(need(files, base + suffix), thug1Port.LEVEL, true));
    // (PC-THUG1-22, round BATCH11: a level with drivable cars keeps them - THUG1's driving scripts callable, the goals
    // that unlock its cars counted as won, THUGPRO's edits that cut a car's way taken back: drivable_cars.ts, from
    // THUG1's own data)
    const unlocks: CarUnlocks | null =
        port !== null && pc.on("PC-THUG1-22") ? carUnlocks(array, [...levelSources, ...port.shared]) : null;
    if (unlocks?.cars.length)
        report.push(
            `drivable cars (PC-THUG1-22): ${unlocks.cars.map((c) => qb.nameText(c, names)).join(", ")}; goals counted as won: ${[...unlocks.goals].map((g) => qb.nameText(g, names)).join(", ") || "none"}`,
        );
    // (TP-32 ... TP-36: THUGPRO's node edits, made to THUG1's array - converted from there as THUG1's own)
    const allEdits = keepCarsAtStart(COMPAT.edits.get(code.toLowerCase()), unlocks, report);
    const [edits, netOnly] = allEdits === undefined ? [undefined, []] : notOutsideNetGames(allEdits, array);
    if (edits !== undefined) report.push(...handEdits.applyNodeEdits(array, names, edits, code));
    if (netOnly.length)
        report.push(
            `THUGPRO's edits left out, the nodes are absent in net games: ${netOnly.length} (${netOnly.join(", ")})`,
        );
    // (TPN-THUG1-2: THUGPRO's own nodes - thugpro_new.ts; kept whole by the node pass)
    let forced = new Set<Struct>();
    if (tpNew !== null) {
        const r = thugproNew.applyNodes(array, names, tpNew.level, tpNew.side, tpNew.modelOk, absentInNetGames);
        forced = r.forced;
        report.push(...r.report.map((l) => `  ${l}`));
        for (const s of r.skipped) report.push(`  THUGPRO new, left out: ${s}`);
    }
    // (the nodes a kill may name: any of the level's - KillSkater's node= takes a waypoint too, San Jose's stands' kills
    // name TRW_teleport_seatsA...; addKillRestarts drops a name the converted level hasn't - round TPRULES)
    const targets = new Set<number>();
    for (const n of array) {
        const nodeName = n instanceof Struct ? n.get("Name") : undefined;
        if (nodeName instanceof Name) targets.add(nodeName.value);
    }
    let kills = nodes.killCommands(scriptQbs, targets, names);
    // (round REACH-T1SCRIPTS: THUG1's own kill of each script, before PC-THUG1-1's restarts and TP-76 - the career's kill
    // zones are THUG1's: thug1_career.ts zoneKills)
    const sourceKills: ReadonlyMap<number, string> = new Map(kills);
    let made: thug1Port.NodePass | null = null;
    let scripts = new Map<number, Buffer>();
    let extra = "";
    let starts = new Map<string, string>();
    let kept: qb.QbValue[] = array;
    const wanted = new Set<number>();
    if (port !== null) {
        for (const s of [...port.shared, ...levelSources]) {
            for (const [value, text] of s.names) if (!names.has(value)) names.set(value, text);
        }
        // (collision-only objects that no script moves: a moved one needs a LevelObject, which THUG2 draws from a sector)
        const moved = thug1Port.movedObjects([...port.shared, ...levelSources], port.thug2);
        const collision = files.has(`${base}.col.xbx`)
            ? new Set(
                  thug1
                      .readCol(need(files, `${base}.col.xbx`), `${base}.col.xbx`)
                      .objects.map((o) => o.checksum)
                      .filter((c) => !moved.has(c)),
              )
            : new Set<number>();
        made = new thug1Port.NodePass(port, array, names, sectors, forced, code, collision);
        kept = made.kept;
        for (const n of kept) {
            const script = n instanceof Struct ? n.get("TriggerScript") : undefined;
            if (script instanceof Name && !kills.has(script.value)) wanted.add(script.value);
        }
    }
    const spawnEdits = COMPAT.spawns.get(code.toLowerCase()); // (TP-31)
    const convertedStats = nodes.convertNodes(
        kept,
        names,
        kills,
        ["pos"],
        made ? made.asIs : [],
        wanted,
        spawnEdits === undefined && pc.on("PC-THUG1-3"),
    );
    const converted = convertedStats[0];
    const stats = convertedStats[1];
    if (spawnEdits !== undefined) {
        report.push(applySpawns(converted, names, spawnEdits, code));
        for (const [script, call] of kills) {
            for (const old of Object.keys(spawnEdits.renamed ?? {})) {
                if (call.toLowerCase().includes(old.toLowerCase())) {
                    throw new FormatError(`${code}: TP-31 renames ${old}, the kill ${hex8(script)} sends to it`);
                }
            }
        }
    }
    if (pc.on("PC-THUG1-1")) kills = nodes.addKillRestarts(converted, kills, names);
    // TP-76: the kill zones as THUGPRO's (thug2-thugpro-compat/thugpro_kills.ts; its install set by the command)
    kills = thugproKills.killZones(name, kills, converted, names, report);
    const triggers = nodes.killTriggerNames(converted, kills);
    let scriptReport = "";
    // (round T1NJGOALS: who runs each of the level's scripts, as free skate found it - the career's translation again of
    // the scripts free skate cut down, thug1_career.ts)
    let levelContexts: ReadonlyMap<number, ReadonlySet<scriptPort.Context>> = new Map();
    // (round PORTGAP 4: THUGPRO's scripts name THUG1's globals by the names the level declares them - core
    // Translator.scopeCompiled; as written without a translation)
    let levelScope = (code: Buffer): Buffer => code;
    // (round TRIGGERONLY: the scripts free skate brought only for the TriggerScripts list - core keptOnly: nothing runs
    // them, the career reads the level as if they weren't there and brings its own copy where it runs one)
    let levelKeptOnly: ReadonlySet<number> = new Set();
    let newScripts: NewScripts | null = null;
    if (port !== null && made !== null) {
        const adds =
            tpNew === null
                ? []
                : tpNew.level.entries
                      .filter((e) => e.kind === "script" && e.op === "add")
                      .map((e) => handEdits.checksumOf(e.target));
        const won = unlocks?.cars.length ? unlocks.goals : undefined;
        const ported = thug1Port.portScripts(
            port,
            levelSources,
            converted,
            array,
            kills,
            names,
            struct,
            won === undefined ? adds : [...adds, ...port.driving],
            won ?? [],
            made,
        );
        scripts = ported.scripts;
        if (tpNew !== null) {
            newScripts = prepareNewScripts(tpNew, port, converted, scripts, kills, names, sectors, unlocks);
            report.push(...newScripts.report);
        }
        checkRenamed(spawnEdits, scripts, code);
        starts = ported.starts;
        scriptReport = ported.report;
        // (round TRIGGERONLY: who runs the scripts - not the TriggerScripts list's scripts nothing runs, core runContexts)
        levelContexts = ported.translator.runContexts();
        const levelTranslator = ported.translator;
        levelScope = (code) => levelTranslator.scopeCompiled(code);
        levelKeptOnly = new Set(ported.translator.keptOnly);
        // (round T1BRING) A kill node's trigger script is no root of free skate's translation (the kill pass writes its kill as a
        // command of the node's own), but the node runs it - as it runs any trigger script, by whoever crosses it. The career
        // translates the level's kill scripts again with the rest of the scripts free skate cut down; without a runner they
        // were translated as run by ANY object, where THUG2's SK3_KillSkater (a skater command) isn't kept: the career's copy
        // of FL_Water02Script lost its kill (270 statements over the levels). Their runner is the node's.
        const withKills = new Map(levelContexts);
        for (const n of converted) {
            const script = n.get("TriggerScript");
            if (!(script instanceof Name) || !kills.has(script.value) || withKills.get(script.value)?.size) continue;
            withKills.set(script.value, new Set([thug1Port.runsBy(n, names)]));
        }
        levelContexts = withKills;
        // (the sectors whose trigger script runs keep their trigger faces)
        for (const n of converted) {
            const nodeName = n.get("Name");
            if (
                n.get("TriggerScript") instanceof Name &&
                nodeName instanceof Name &&
                nodes.classOf(n, names) === "levelgeometry"
            ) {
                triggers.add(nodeName.value);
            }
        }
        const levelAnims = q.calls(qb.checksum("load_level_anims"));
        const anims = levelAnims.filter(([c]) => port.thug2.scripts.has(c)).map(([c]) => qb.nameText(c, names));
        // (THUG1's own people: the THUG1 sets the level loads, in our form - thug1_peds.ts)
        if (port.peds !== null && made.ownSexes.size) {
            for (const [c] of levelAnims) {
                const own = port.peds.extraScript(c);
                if (own !== null) made.ownExtras.set(own[0], own[1]);
            }
        }
        // (round REACH-T1SCRIPTS: the animations THUG1's career scripts play on the level's people by name, loaded with
        // the rest of theirs - thug1_port.ts namedPeopleAnims)
        if (careerPre !== null && port.peds !== null && made.ownSexes.size) {
            const people = new Set([...made.nodeAnims.keys()].filter((n) => !made.animalNodes.has(n)));
            const peds = port.peds;
            const named = thug1Port.namedPeopleAnims(
                [...thug1Career.careerSources(careerPre), ...levelSources],
                people,
                (a) => peds.isAnim(a),
            );
            const before = made.ownMore.size;
            for (const a of named) made.ownMore.add(a);
            if (made.ownMore.size > before)
                report.push(
                    `  people's animations the career's scripts play by name, loaded: ${made.ownMore.size - before}`,
                );
        }
        // (round OWNPARTICLES, D-153: THUG1's own particle textures the level has loaded in THUG1 - its start-up's list and
        // the level's own LoadAllParticleTextures -, written beside it as thug1_<name> and loaded by its
        // LoadAllParticleTextures: thug1_particle_textures.ts)
        // (and, round ENGINEPARTICLES - D-155 -, the ones THUG2's engine draws by name: the weather's)
        const levelLoads = [...port.startupParticleLoads, ...thug1Particles.loads(levelSources)];
        const ownLoads = thug1Particles.writeTextures(
            levelLoads,
            thug1Particles.fileTextures(levelLoads, port.ownParticles.values()),
            port.thug1Data,
            outDir,
        );
        if (ownLoads.written.length)
            report.push(`  particle textures (THUG1's own, as thug1_<name>): ${ownLoads.written.join(", ")}`);
        if (ownLoads.missing.length)
            report.push(`  particle textures THUG1 loads without a picture: ${ownLoads.missing.join(", ")}`);
        const unloaded = [...made.ownParticleTextures].filter(
            (t) => !ownLoads.written.some((w) => w.toLowerCase() === t.toLowerCase()),
        );
        if (unloaded.length)
            report.push(`  particle objects' textures of THUG1's own the level doesn't load: ${unloaded.join(", ")}`);
        extra =
            ported.globalsText +
            thug1Port.levelScriptsNs(
                made,
                anims,
                new Set([...scripts.keys(), ...port.thug2.scripts]),
                thug1Particles.loadLines(name, ownLoads.written),
            );
        // (round FSMENUS, D-189: no pause list of the level's own in free skate - THUG2's pause menu; round FSPAUSE's list
        // is no longer made)
        // (round T1GOALSCRIPTS: THUG1's cameras of the level - its LoadCameras: the goals' intro / start / success
        // cameras - beside the level's files, loaded by the level's LoadCameras as THUG1's own level loads them, in every
        // mode: free skate's scripts play them too, as THPS4's - thug1_cameras.ts)
        const cams = thug1Cameras.levelCameras(q, files);
        if (cams.cameras.length && !scripts.has(qb.checksum("LoadCameras"))) {
            fs.mkdirSync(outDir, { recursive: true });
            extra += thug1Cameras.writeCameras(cams.cameras, outDir, name);
            report.push(`  cameras: ${cams.cameras.length}`);
        }
        if (cams.missing.length)
            report.push(`  cameras its LoadCameras names, not in its archives: ${cams.missing.join(", ")}`);
    }
    // (the kill scripts the level's brought scripts call written too - THUGPRO's TPN-THUG1-3 ones among them)
    const calling = [
        ...scripts.values(),
        ...(newScripts?.adds.values() ?? []),
        ...(newScripts?.later.map((l) => l.code) ?? []),
    ];
    let text = nodes.nodeArrayNs(`${name}_NodeArray`, converted, names, kills, calling) + extra;
    // (round T1GAP5: the prefix= texts THUG1's scripts pass that THUG2's prefix rule misses for some of THUG1's nodes -
    // the level's and its career's, all in THUG1's one array - listed for the engine: thug1_prefixes.ts. NJ's "Help
    // Eric" made its barrier triggers by prefix="TRGP_G_Gaps5_Car" - none in THUG2)
    if (port !== null) {
        const nodeNames: string[] = [];
        for (const n of array) {
            const nodeName = n instanceof Struct ? n.get("Name") : undefined;
            if (nodeName instanceof Name) nodeNames.push(qb.nameText(nodeName.value, names));
        }
        const passed = thug1Prefixes.passedPrefixes(
            [
                ...[".qb", "_scripts.qb", "_sfx.qb"]
                    .filter((x) => files.has(base + x))
                    .map((x) => need(files, base + x)),
                ...port.sharedData,
            ],
            names,
        );
        const listed = thug1Prefixes.stringPrefixes(passed, nodeNames);
        if (listed.length) {
            text += thug1Prefixes.stringPrefixesNs(`${name}_NodeArray`, listed);
            report.push(`  prefix= texts THUG2's prefix rule misses, listed for the engine: ${listed.length}`);
        }
    }
    // (TrickObject / Cluster stay on every node, as THUG1 and THUGPRO have them: a trick object whose sector the scene
    // hasn't is tolerated by the graffiti code - PC-THUG1-12 retired)
    fs.mkdirSync(outDir, { recursive: true });
    const qbPath = path.join(outDir, `${name}.qb`);
    // (network games: path followers, peds and cars kept out - no path manager or ped animations there -, restarts for the players)
    // (nodes.netGameNodes, its two parts: PC-THUG1-14 required, PC-THUG1-2 our own change - port_changes.ts)
    pc.required("PC-THUG1-14");
    const [absentText, absent] = nodes.absentInNetGames(text, scripts);
    const [netText, spawns] = pc.on("PC-THUG1-2") ? nodes.netRestarts(absentText) : [absentText, 0];
    const marked = absent + spawns;
    text = netText;
    if (marked) report.push(`  ${marked} node(s) changed for network games`);
    // TP-77: THUG1's trigger scripts THUGPRO's port took off - nothing in network games (round FIX B6)
    const off = netTriggersOff(text, COMPAT.netTriggersOff.get(code.toLowerCase()) ?? [], kills);
    text = off.text;
    if (off.nodes) report.push(`TP-77: ${off.nodes} node(s) run their trigger script outside network games only`);

    let newReported = false;
    let goalsReported = false;
    let goals: thugproGoals.GoalScripts | null = null;
    let broughtNew = new Map<number, Buffer>(); // (TPN-THUG1-3: THUGPRO's scripts written - TP-80 follows them)
    let calleesReported = false;
    let calleesNs = ""; // (TP-80: THUGPRO's global values its scripts name, with the node array's text)
    // (round BATCH12: the scripts THUG1's own goals_script calls that create a drivable car - read before TP-73 puts
    // THUGPRO's goals_script in its place)
    let thug1Creators = new Map<number, number[]>();
    let sharedReported = false;
    let idleReported = false;
    const writeQb = (source: string): void => {
        common.nsCompile(ns, source, qbPath);
        if (scripts.size) fs.writeFileSync(qbPath, scriptPort.appendScripts(fs.readFileSync(qbPath), scripts, names));
        if (newScripts !== null && port !== null) {
            // (TPN-THUG1-3: THUGPRO's level scripts set / emptied / added in the compiled .qb)
            const [data, lines, brought] = applyNewScripts(
                newScripts,
                fs.readFileSync(qbPath),
                port,
                converted,
                names,
                sectors,
                levelScope,
            );
            fs.writeFileSync(qbPath, data);
            if (!newReported) report.push(...lines);
            newReported = true;
            broughtNew = brought;
        }
        if (COMPAT.goalsInstall !== null && port !== null) {
            // (TP-73: THUGPRO's goal scripts - its goals_script replacing ours, the goal scripts it reaches that ours
            // hasn't, THUGPRO's global ones they call; thug2-thugpro-compat/thugpro_goals.ts)
            const data = fs.readFileSync(qbPath);
            const defined = new Set(new qb.QbFile(data, "qb", true).scripts.keys());
            const nodeNames = new Set(
                converted.flatMap((n) => (n.get("Name") instanceof Name ? [(n.get("Name") as Name).value] : [])),
            );
            goals = thugproGoals.goalScripts({
                thugpro: COMPAT.goalsInstall,
                key: name,
                thug2: port.thug2,
                ours: { scripts: defined, nodes: nodeNames },
                engineOnly: COMPAT.goals.engineOnly,
            });
            if (goals !== null) {
                const thug1Goals = starts.get("goals_script");
                if (unlocks?.cars.length && thug1Goals !== undefined)
                    thug1Creators = carCreators(
                        unlocks.cars,
                        [qb.checksum(String(thug1Goals))],
                        [new scriptPort.Source(data, "level", true), ...port.shared],
                    );
                const allNames = new Map([...goals.names, ...names]);
                fs.writeFileSync(
                    qbPath,
                    thugproGoals.replaceScripts(data, goals.scripts, (d, m) =>
                        scriptPort.appendScripts(d, m, allNames),
                    ),
                );
                if (!goalsReported) report.push(...goals.report);
                goalsReported = true;
            }
        }
        if (COMPAT.calleesInstall !== null && port !== null && broughtNew.size) {
            // (TP-80: what THUGPRO's scripts TPN-THUG1-3 wrote call that neither THUG2 nor the level defines, THUGPRO's -
            // its level's files, thugpro_qb.prx -, into the level's .qb; thug2-thugpro-compat/thugpro_goals.ts)
            const data = fs.readFileSync(qbPath);
            const q = new qb.QbFile(data, "qb", true);
            const c = thugproGoals.thugproCallees({
                thugpro: COMPAT.calleesInstall,
                key: tpNew?.level.key ?? name,
                thug2: port.thug2,
                ours: {
                    scripts: new Set(q.scripts.keys()),
                    nodes: new Set(
                        converted.flatMap((n) =>
                            n.get("Name") instanceof Name ? [(n.get("Name") as Name).value] : [],
                        ),
                    ),
                    globals: new Set(q.globals.map(([k]) => k.value)),
                },
                brought: broughtNew,
                engineOnly: COMPAT.goals.engineOnly,
                sourceDefines: thug1Defines([...levelSources, ...port.shared]),
            });
            if (c !== null) {
                const allNames = new Map([...c.names, ...names]);
                if (c.scripts.size) fs.writeFileSync(qbPath, scriptPort.appendScripts(data, c.scripts, allNames));
                for (const [k, v] of c.names) if (!names.has(k)) names.set(k, v);
                const have = new Set([...q.scripts.keys(), ...q.globals.map(([k]) => k.value)]);
                const [sourceNs, sourceBrought] = sourceGlobalsNs(c, have, [...levelSources, ...port.shared], names);
                if (c.globalsNs + sourceNs) calleesNs = c.globalsNs + sourceNs;
                for (const v of sourceBrought) have.add(v);
                if (!calleesReported) {
                    report.push(...thugproGoals.calleesReport("THUGPRO's level scripts (TPN-THUG1-3)", c));
                    report.push(...sourceNotBrought(c, have, "TPN-THUG1-3"));
                }
                calleesReported = true;
            }
        }
        // (idle loops that would spin: `while { Obj_WaitAnimFinished }` with no animation playing ends its wait at once
        // and never yields - THUGPRO's SE_ATVDriver02 / 04 in Hotter Than Hell, on our THUG1 riders, hung the game.
        // The wait made a frame's: script_check.yieldingIdleLoops)
        const [idle, spun] = scriptCheck.yieldingIdleLoops(fs.readFileSync(qbPath));
        if (spun) {
            fs.writeFileSync(qbPath, idle);
            if (!idleReported) report.push(`  ${spun} idle loop(s) on Obj_WaitAnimFinished made to wait a frame`);
            idleReported = true;
        }
        // PC-THUG1-17 (required): the node fields shared, every node kind - the last step, after everything that reads
        // the nodes' own fields (the text passes above, groundRestartsAt's rewrite through this): nodes.shareNodeFields
        pc.required("PC-THUG1-17");
        const shared = nodes.shareNodeFieldsIn(qbPath, `${name}_NodeArray`, name);
        if (!sharedReported) report.push(`  node fields shared: ${shared.includes} structures, ${shared.nodes} nodes`);
        sharedReported = true;
    };

    writeQb(text);
    if (goals !== null) {
        // (TP-73: THUGPRO's goals_script, its global values - THUGPRO_G_* - with the node array's text)
        const g: thugproGoals.GoalScripts = goals;
        starts.set("goals_script", g.goalsScript);
        if (g.globalsNs) text += g.globalsNs;
        // (round BATCH12 - the user's decision 2026-12-14: THUGPRO's goals are for network games; outside them a car
        // THUG1's goals_script created - Moscow's Lada: RU_Goals -> RU_CreateParkedCar - is created as THUG1 does. A
        // goals_script of ours runs THUGPRO's, then, outside network games, the THUG1 scripts that create a car
        // THUGPRO's way doesn't)
        if (unlocks?.cars.length && thug1Creators.size && port !== null) {
            const level = new scriptPort.Source(fs.readFileSync(qbPath), "level", true);
            const startNames = [...starts.values()].map((v) => qb.checksum(String(v)));
            const made = carsCreatedFrom(unlocks.cars, startNames, [level, ...port.shared]);
            const calls = [
                ...new Set(unlocks.cars.filter((c) => !made.has(c)).flatMap((c) => thug1Creators.get(c) ?? [])),
            ].filter((sc) => level.scripts.has(sc) || port.shared.some((x) => x.scripts.has(sc)));
            if (calls.length) {
                const wrapper = `THUG1_${name}_Goals`;
                text +=
                    `script ${wrapper} {\n    ${g.goalsScript} \n    if InNetGame {\n    } else {\n` +
                    calls.map((sc) => `        ${qb.nameText(sc, names)} \n`).join("") +
                    "    }\n}\n";
                starts.set("goals_script", wrapper);
                report.push(
                    `  THUG1's car creators outside network games (THUGPRO's goals_script, TP-73, in them): ${calls.map((sc) => qb.nameText(sc, names)).join(", ")}`,
                );
            }
        }
        writeQb(text);
    }
    if (calleesNs) {
        // (TP-80: THUGPRO's global values the scripts it brought name)
        text += calleesNs;
        writeQb(text);
    }
    // (PC-THUG1-22: the drivable cars the converted level's start scripts create or that are there from the start - one
    // whose way something cut, such as THUGPRO's goals_script, TP-73, kept for its net games' goals, is reported absent)
    if (unlocks?.cars.length && port !== null) {
        const level = new scriptPort.Source(fs.readFileSync(qbPath), "level", true);
        const startNames = [...starts.values()].map((v) => qb.checksum(String(v)));
        const made = carsCreatedFrom(unlocks.cars, startNames, [level, ...port.shared]);
        const placed = new Set(
            converted.flatMap((n) => {
                const v = n.get("Name");
                const atStart = n.entries.some(
                    ([k, f]) => k === null && f instanceof Name && f.value === CREATED_AT_START,
                );
                return v instanceof Name && atStart ? [v.value] : [];
            }),
        );
        const absent = unlocks.cars.filter((c) => !made.has(c) && !placed.has(c));
        report.push(
            `  drivable cars there in free skate: ${unlocks.cars.length - absent.length} of ${unlocks.cars.length}` +
                (absent.length
                    ? `; absent (its way cut by an edit kept - THUGPRO's goals_script, TP-73, for its net games): ${absent.map((c) => qb.nameText(c, names)).join(", ")}`
                    : ""),
        );
    }
    report.push(
        `  nodes: ${converted.length} of ${array.length} kept ${valueText(stats)}; ${triggers.size} kill zones; ` +
            "TrickObject / Cluster kept as THUG1 has them",
    );
    if (made !== null) {
        const counts = [...made.counts].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] - b[1]));
        report.push(`  made: ${counts.map(([k, v]) => `${k} ${v}`).join(", ")}`);
        report.push(`  ${scriptReport}`);
    }
    // (cmdConvert redoes the .qb with this once the collision is written: nodes.groundRestarts)
    const recheck = (levelDir: string): string[] => {
        // (THUG2 plays the sounds of the terrains a level's LoadTerrain loads: every terrain the written collision's
        // faces have is loaded: nodes.withLoadTerrain, round TERRAINSOUND)
        const col = thug2Col.readCol(
            fs.readFileSync(path.join(levelDir, `${name}.col.xbx`)),
            name,
            [thug2Col.VERSION],
            {
                tree: false,
            },
        );
        text = nodes.withLoadTerrain(text, nodes.terrainNames(nodes.colTerrains(col)));
        writeQb(text);
        if (!pc.on("PC-THUG1-5")) return []; // (our own change - port_changes.ts)
        const [changed, groundReport] = nodes.groundRestartsAt(text, levelDir, name);
        if (groundReport.length) writeQb(changed);
        return groundReport;
    };
    // (round THUG1CAREER) the level's career: THUG1's goal nodes, its goals script and what it reaches, under the
    // career's names - thug1_career.ts; loaded only in the career (career_qb)
    let career: thug1Career.CareerLevel | null = null;
    if (careerPre !== null && port !== null) {
        // (round T1GOALSCRIPTS: the scripts the written .qb defines - a kill script no node triggers isn't one of them;
        // the career brings those it reaches with their own kill)
        const levelQb = fs.readFileSync(qbPath);
        const levelScripts = new Set(
            [...new qb.QbFile(levelQb, `${name}.qb`, true).scripts.keys()].filter((s) => !levelKeptOnly.has(s)),
        );
        const triggeredByNodes = new Set(
            converted.flatMap((n) => {
                const t = n.get("TriggerScript");
                return t instanceof Name ? [t.value] : [];
            }),
        );
        career = thug1Career.careerLevel({
            port,
            shared: thug1Career.careerSources(careerPre),
            levelFiles: [".qb", "_scripts.qb", "_sfx.qb"]
                .filter((suffix) => files.has(base + suffix))
                .map((suffix) => need(files, base + suffix)),
            array,
            names,
            converted,
            levelScripts,
            ownKills: new Set([...kills.keys()].filter((k) => !levelScripts.has(k))),
            zoneKills: new Map(
                [...kills]
                    .filter(([k]) => levelScripts.has(k) && triggeredByNodes.has(k))
                    .map(([k, written]): [number, [string, string]] => [k, [sourceKills.get(k) ?? "", written]]),
            ),
            levelQbScripts: thugproNew.rawScripts(levelQb),
            levelContexts,
            struct,
            sectors,
            code,
            level: name,
            loads: careerLoads,
            thug2Cutscenes: careerCuts?.thug2 ?? new Set(),
            cutsceneCallees: careerCuts?.callees ?? new Set(),
            newStory: careerCuts?.newStory ?? null,
            freeSkate: made,
        });
        if (career !== null) {
            const careerPath = path.join(outDir, `${name}_career.qb`);
            common.nsCompile(ns, career.text, careerPath);
            if (career.scripts.size)
                fs.writeFileSync(
                    careerPath,
                    scriptPort.appendScripts(fs.readFileSync(careerPath), career.scripts, career.names),
                );
            report.push(...career.report.map((l) => `  ${l}`));
        }
    }
    return { triggers, starts, recheck, career };
}

// PC-THUG1-22 (our own change - port_changes.ts): THUG1's driving scripts (player_controlled_vehicle.qb - the player's
// car, its camera, every car's setup -, misc\car_scripts.qb - SetupDrivableCar, the "Press ... to drive" prompt, getting
// in and out) written to <out>\scripts\... in their THUG2 form (DRIVING_EDITS: decompiled with ns.exe, edited,
// compiled): THUG2 ships both files empty but loads them (its qdir.txt) and keeps the engine side - the Vehicle /
// VehicleCamera / VehicleSound components, the skater's SetDriving / Driving, BroadcastEnterVehicle - and the scripts
// that call into them (goal_initialize_skater's GetVehicleSetup, switch_control's ToggleUserControlledVehicleMode).
// make_menu_level puts them in the data overlay's scripts folder, where they replace the empty ones
// (ported_levels.installFiles). Their scripts are then the game's own for the scripts of the levels the change names
// (port.driving: the levels with a drivable car - drivable_cars.ts). Returns the files written.
export function drivingScripts(port: thug1Port.Thug1Port, qbPre: string, out: string, ns: string): string[] {
    const written: string[] = [];
    for (const file of portChanges.drivingFiles(COMPAT.portChanges)) {
        const data = prx.find(qbPre, file);
        if (data === null) {
            print(`warning: PC-THUG1-22: ${file} not in ${qbPre} - THUG1's drivable cars stay parked`);
            continue;
        }
        const source = new scriptPort.Source(data, path.win32.basename(file).toLowerCase(), true);
        for (const name of source.scripts.keys()) port.driving.add(name);
        const target = path.join(out, ...file.split(/[\\/]/));
        fs.mkdirSync(path.win32.dirname(target), { recursive: true });
        const edits = DRIVING_EDITS[file.toLowerCase()];
        if (edits === undefined) {
            fs.writeFileSync(target, data);
        } else {
            const work = fs.mkdtempSync(path.join(os.tmpdir(), "tmp"));
            try {
                const qbFile = path.join(work, "thug1.qb");
                const nsFile = path.join(work, "thug1.ns");
                fs.writeFileSync(qbFile, data);
                const result = spawnSync(ns, ["-d", qbFile, "-o", nsFile]);
                if (result.error) throw result.error;
                if (result.status !== 0 || !fs.existsSync(nsFile)) exitWith(`ns couldn't decompile THUG1's ${file}`);
                const text = fs.readFileSync(nsFile, "latin1");
                common.nsCompile(ns, applyTextEdits(text, edits, file), target);
            } finally {
                fs.rmSync(work, { recursive: true, force: true });
            }
        }
        // (round STARTNAMES) a start file of the overlay: its scripts and globals are the game's at start
        port.thug2.startUpFile(fs.readFileSync(target), path.win32.basename(file).toLowerCase());
        written.push(file);
    }
    return written;
}

// Python's str.title() (ASCII): each run of letters capitalised.
function title(text: string): string {
    return text.replace(/[A-Za-z]+/g, (word) => word[0]!.toUpperCase() + word.slice(1).toLowerCase());
}

export function cmdConvert(args: Args): void {
    const out = args.out || path.join(args.thug2, STAGING);
    args.ns = requireNs(args.ns); // (--ns, NEVERSCRIPT, ... or `npx thug2-neverscript fetch` - lib/neverscript.ts)
    if (!prePath(args, "qb.pre")) exitWith(`${args.thug1}: THUG1's Data\\pre not found`);
    const levelsFile = levelsQb(args);
    const structs = levelStructs(args, levelsFile);
    setCompat(args.compat, !args.noThugproNew, !args.noPortChanges);
    // (round THUG1CAREER) the career's source conversion (D-144) names its levels as the converted levels it is the
    // career layer of (THUGPRO's hh for THUG1's SE): the folder and Load_ script are the level's identity, not its content
    if (args.careerLevelNames !== null) COMPAT.levelNames = compatLevelNames(compat.load(args.careerLevelNames));
    for (const [id, what] of portChanges.IMPLEMENTED) {
        const e = COMPAT.portChanges.entries.get(id);
        if (e?.required) continue;
        if (!COMPAT.portChanges.on(id)) print(`our own change ${id} off: ${what}`);
    }
    const thug2Loads = thug2LoadScripts(args.thug2);
    // (--static: only the geometry's nodes, restarts, rails and kill zones, as before the scripts were brought)
    // (THUG1's own people - thug1_peds.ts - unless --thug2-peds)
    const port = args.static
        ? null
        : new thug1Port.Thug1Port(args.thug2, prePath(args, "qb.pre")!, !args.thug2Peds, faceFlags);
    const wanted = args.levels.length ? args.levels : LEVELS.filter((info) => info[5]).map((info) => info[0]);
    staging.prepareStaging(out, !args.levels.length);
    fs.mkdirSync(out, { recursive: true });
    if (port !== null) {
        // (round STARTNAMES) the names the overlay's start-up Levels.qb defines for THUG1's levels - each one's entry in
        // the level list, Load_<name> / Level_<name> (core Thug2.startUpLevel): a level never brings THUG1's own
        // definition of one (THUG1's level structure level_NJ is the checksum of the list's level_nj)
        for (const [code] of LEVELS)
            port.thug2.startUpLevel({
                level: levelName(code, structs.get(code.toLowerCase()), thug2Loads, args.legacyNames),
            });
        const written = drivingScripts(port, prePath(args, "qb.pre")!, out, args.ns);
        if (written.length) print(`THUG1's driving scripts (PC-THUG1-22): ${written.join(", ")}`);
    }
    // TP-73: THUGPRO's goal scripts, read from its install (none there: THUG1's goals_script as our port has it)
    COMPAT.goalsInstall = port !== null && COMPAT.goals.enabled ? thugproGoals.openThugpro(args.thugpro) : null;
    // TP-80: the scripts THUGPRO's brought scripts (TPN-THUG1-3 / -4) call, read from its install
    COMPAT.calleesInstall =
        port !== null && COMPAT.new.size ? (COMPAT.goalsInstall ?? thugproGoals.openThugpro(args.thugpro)) : null;
    // TP-76: THUGPRO's kill zones, read from its install (none there: ours as they are)
    // (the THUG2 sounds a kill's DeathSound may name - nodes.thug2Sound; round TPRULES)
    nodes.useThug2Sounds(args.thug2);
    thugproKills.useNs(args.ns); // (TP-76's carried scripts are decompiled with the converter's ns)
    thugproKills.useThug2(port?.thug2 ?? null); // (the scripts THUGPRO's kill-free trigger scripts call that THUG2 has)
    thugproKills.useInstall(COMPAT.killZones ? (COMPAT.goalsInstall ?? thugproGoals.openThugpro(args.thugpro)) : null);
    // TPN-THUG1-1 ... TPN-THUG1-4: what is new in THUGPRO, read from its install (thugpro_new.ts); missing: warned, left out
    const install = new thugproNew.Install(args.thugpro);
    const okModels = new Set<string>();
    if (COMPAT.new.size && port !== null) {
        if (!install.exists()) {
            print(
                `warning: THUGPRO's install not found (${args.thugpro}): what is new in THUGPRO (TPN-THUG1-1 ... TPN-THUG1-4) left out`,
            );
            COMPAT.new = new Map();
        } else {
            port.extraRoots.push(out);
            okModels.clear();
            for (const requested of wanted) {
                const level = COMPAT.new.get(requested.toLowerCase());
                if (level === undefined) continue;
                const bad = new Set<string>();
                for (const e of level.entries) {
                    if (e.kind !== "asset") continue;
                    // (round THUG1ALL: a model THUG1 has is THUG1's own - thug1_models.ts -, not THUGPRO's copy)
                    const model = e.target
                        .replace(/^models[\\/]/i, "")
                        .replace(/\.(tex|col|mdl|skin|cas)\.xbx$|\.qb$/i, "")
                        .toLowerCase();
                    if (["mdl", "skin"].some((x) => port.thug1Models.has(`${model}.${x}`))) {
                        print(`${requested} ${e.id} ${e.target}: THUG1's own model instead of THUGPRO's`);
                        continue;
                    }
                    const data = install.read(level, e);
                    const why =
                        typeof data === "string" ? data : thugproNew.crc(data) !== e.crc32 ? "checksum differs" : null;
                    const base = e.target.replace(/\.[^.\\]+(\.xbx)?$/, "");
                    if (why !== null || typeof data === "string") {
                        print(`warning: ${requested} ${e.id} ${e.target}: ${why} - left out`);
                        bad.add(base);
                        continue;
                    }
                    const target = path.join(out, ...e.target.split(/[\\/]/));
                    fs.mkdirSync(path.win32.dirname(target), { recursive: true });
                    fs.writeFileSync(target, data);
                }
                for (const model of thugproNew.assetModels(level))
                    if (!bad.has(`models\\${model.replace(/\.(mdl|skin)$/, "")}`)) okModels.add(model);
            }
            for (const m of okModels) port.models.add(m);
        }
    }
    const modelOk = (model: string): boolean => {
        const k = model.toLowerCase().replaceAll("/", "\\");
        if (okModels.has(k)) return true;
        const file = path.join(args.thug2, "Data", "models", `${k}.xbx`);
        return fs.existsSync(file);
    };
    const sounds =
        port === null
            ? null
            : new Thug1Sounds(path.dirname(path.dirname(prePath(args, "qb.pre")!)), path.join(args.thug2, "Data"));
    const manifest: { levels: Record<string, unknown>[] } = { levels: [] };
    let report: string[] = [];
    // (round THUG1CAREER) THUG1's story: the levels converted with their career (thug1_career.ts)
    const careerPre = port !== null && !args.noCareer ? prePath(args, "qb.pre")! : null;
    const careerLevels: thug1Career.ConvertedCareerLevel[] = [];
    // (the levels THUG1's story names - chapter_info.qb CHAPTER_LEVELS - by their load scripts: only they get a career)
    const storyLoads = new Set<number>();
    const storySource =
        careerPre !== null
            ? thug1Career.careerSources(careerPre).find((s) => s.label === thug1Career.STORY_FILE)
            : undefined;
    const chapterLevels = storySource?.globals.get(qb.checksum("CHAPTER_LEVELS"));
    for (const l of Array.isArray(chapterLevels) ? chapterLevels : []) {
        const load = l instanceof Struct ? l.get("checksum") : undefined;
        if (load instanceof Name) storyLoads.add(load.value);
    }
    // (and the level select's other levels - opened by their flags - with the names it gave every level)
    const select = careerPre !== null ? selectLevels(careerPre) : [];
    for (const l of select) storyLoads.add(l.load);
    const selectTitle = new Map(select.map((l) => [l.load, l.text]));
    // (round T1STORY) every level's load script as converted, by THUG1's (thug1_career.ts CareerInput.loads) - and
    // (round STARTNAMES) its level structure: THUG1's level_SC is the level list's Level_thug1_sc
    const careerLoads = new Map<number, string>();
    for (const [code] of LEVELS) {
        const struct = structs.get(code.toLowerCase());
        const load = loadOf(struct);
        const name = levelName(code, struct, thug2Loads, args.legacyNames);
        if (load !== null) careerLoads.set(load, portedLevels.loadScriptName({ level: name }));
        const own = struct?.get("structure_name");
        if (own instanceof Name) careerLoads.set(own.value, portedLevels.structName({ level: name }));
    }
    // (round PORTGAP 4) the globals every level's scripts change, before anything is translated: THUG1's state is the
    // game's whatever level changes it, in each career translated before that level too (core setGameChanged)
    if (port !== null)
        for (const requested of wanted) {
            const info = BY_CODE.get(requested.toLowerCase());
            if (info === undefined) continue;
            const files = levelFiles(args, info[0]);
            const base = baseOf(info[0]);
            scriptPort.setGameChanged(
                scriptPort.changedIn(
                    [".qb", "_scripts.qb", "_sfx.qb"]
                        .filter((suffix) => files.has(base + suffix))
                        .map((suffix) => new scriptPort.Source(need(files, base + suffix), thug1Port.LEVEL, true)),
                ),
            );
        }
    // (round T1CUT) THUG1's cutscenes, every one (thug1_cutscenes.ts): before the levels, whose careers bring the
    // scripts the cutscenes' own call
    const careerCuts =
        careerPre !== null && port !== null ? convertCutscenes(args, port, careerPre, careerLoads, out, report) : null;
    // (round T1CUT2) THUG1's new story's start (thug1_new_story.ts): its start level - the CAS room - gets a career
    if (careerCuts !== null && careerPre !== null) {
        careerCuts.newStory = newStoryOf(args, careerPre, structs);
        if (careerCuts.newStory !== null) storyLoads.add(careerCuts.newStory.start);
        // (round MENURULE) and THUG1's other front-end rooms (their structures' frontend_level: its board shop, which the
        // career's pause menu loads): free skate's copy leaves out the menu the room opens (D-197), the career's keeps it
        if (careerCuts.newStory !== null)
            for (const s of structs.values()) {
                const load = thug1Port.isFrontEndRoom(s) ? loadOf(s) : null;
                if (load !== null) storyLoads.add(load);
            }
    }
    for (const requested of wanted) {
        const info = BY_CODE.get(requested.toLowerCase());
        if (!info) {
            exitWith(`${requested}: not a THUG1 level this tool knows (${LEVELS.map((c) => c[0]).join(", ")})`);
        }
        const [code, sign, location, icon, levelNum] = info;
        print("converting", code);
        dropAudit.setDropScope(`thug1/${code.toLowerCase()}`);
        const files = levelFiles(args, code);
        const struct = structs.get(code.toLowerCase());
        const name = levelName(code, struct, thug2Loads, args.legacyNames);
        const levelDir = staging.freshLevelFolder(out, name);
        let nodeReport: string[] = [];
        const newLevel = COMPAT.new.get(code.toLowerCase());
        let tpNew: NewContext | null = null;
        if (newLevel !== undefined && port !== null) {
            try {
                tpNew = { level: newLevel, side: thugproSide(args.thugpro, newLevel.key), install, modelOk };
            } catch (e) {
                print(
                    `warning: ${code}: THUGPRO's ${newLevel.archive} unreadable (${String(e)}) - TPN-THUG1-2 ... TPN-THUG1-4 left out`,
                );
            }
        }
        const { starts, recheck, career } = convertLevelNodes(
            files,
            code,
            name,
            args.ns,
            levelDir,
            nodeReport,
            port,
            struct,
            null,
            tpNew,
            loadOf(struct) !== null && storyLoads.has(loadOf(struct)!) ? careerPre : null,
            careerLoads,
            careerCuts,
        );
        const thug1Load = struct?.get("load_script");
        if (career !== null && thug1Load instanceof Name) {
            const structName = struct?.get("name");
            careerLevels.push({
                code,
                name,
                thug1Load: thug1Load.value,
                load: `Load_${name}`,
                title: selectTitle.get(thug1Load.value) ?? (typeof structName === "string" ? structName : title(sign)),
                result: career,
                frontEnd: thug1Port.isFrontEndRoom(struct), // (round T1BEDROOM)
            });
        }
        // (TPN-THUG1-4: THUGPRO's host-toggled level files, as they are - and named by the level structure's
        // more_level_qbs, as THUGPRO's is)
        const moreQbs: string[] = [];
        for (const e of tpNew?.level.entries ?? []) {
            if (e.kind !== "file") continue;
            const data = install.read(tpNew!.level, e);
            if (typeof data === "string" || thugproNew.crc(data) !== e.crc32) {
                nodeReport.push(
                    `  THUGPRO new, left out: ${e.id} ${e.target}: ${typeof data === "string" ? data : "checksum differs"}`,
                );
                continue;
            }
            const target = path.join(out, ...e.target.replaceAll("<level>", name).split(/[\\/]/));
            fs.mkdirSync(path.win32.dirname(target), { recursive: true });
            fs.writeFileSync(
                target,
                thugproFileCallees(
                    data,
                    tpNew!.level.key,
                    path.join(levelDir, `${name}.qb`),
                    port!,
                    new Map(),
                    nodeReport,
                    args.ns,
                    [
                        ...port!.shared,
                        ...[".qb", "_scripts.qb"]
                            .filter((suffix) => files.has(baseOf(code) + suffix))
                            .map((suffix) =>
                                definitions(
                                    new qb.QbFile(need(files, baseOf(code) + suffix), baseOf(code) + suffix, true),
                                ),
                            ),
                    ],
                ),
            );
            moreQbs.push(e.target.replaceAll("<level>", name));
            nodeReport.push(
                `  TPN-THUG1-4 ${e.target.replaceAll("<level>", name)} (THUGPRO's host-toggled level changes)`,
            );
        }
        // (every trigger face keeps its flag, as THUGPRO's: the engine runs a face's node's TriggerScript only when the node
        // has one - a THUG1 face flagged for a node without a script is harmless)
        convertGeometry(files, code, levelDir, name, report, () => true);
        nodeReport = nodeReport.concat(recheck(levelDir));
        // (round NOHIDE: no proximity hiding - the proximity nodes' statements that hide what their other side shows
        // (Venice's zones, San Jose's boxes, the Fire Station's interior) rewritten to keep it shown, the mood they set
        // kept - core proxim_hide.ts; before the z-fighting pass, which reads what the scripts show and hide)
        nodeReport.push(`  ${proximHide.noHideFolder(levelDir, name)}`);
        if (sounds !== null) {
            // (round THUG1ALL: the sounds the level loads that THUG2 hasn't - THUG1's own, thug1_sounds.ts)
            const [missing, found] = sounds.bring(name, fs.readFileSync(path.join(levelDir, `${name}.qb`)));
            if (missing) nodeReport.push(`  sounds THUG2 hasn't: ${missing}, THUG1's own brought: ${found}`);
        }
        // (z-fighting: the scene's coplanar overlaps resolved, once its qb says what is drawn - zfight_resolve.ts)
        common.resolveZFight(levelDir, name, nodeReport);
        report = report.concat(nodeReport);

        // The sky: Levels.qb's sky=, else <code>_sky when the scene archive has one.
        let sky: string | null = null;
        const skyValue = struct?.get("sky");
        const skyCode = typeof skyValue === "string" ? skyValue : `${code}_sky`;
        if (files.has(`${baseOf(skyCode)}.scn.xbx`)) {
            sky = skyName(code, name, skyCode);
            convertGeometry(files, skyCode, path.join(out, "levels", sky), sky, report);
        }
        const structName = struct?.get("name");
        const display = typeof structName === "string" ? structName : title(sign);
        const defaultStats = struct?.get("default_stats");
        const entry: Record<string, unknown> = {
            folder: code,
            level: name,
            sky,
            display: `THUG1 ${sign}`,
            name: display,
            game: "THUG1",
            location,
            icon,
            level_num: levelNum,
            default_stats: typeof defaultStats === "number" ? defaultStats : 6,
            lighting: struct ? common.lighting(struct) : {},
        };
        for (const [k, v] of starts) entry[k] = v; // (startup_script / setup_script / goals_script: THUG1's own, brought along)
        if (moreQbs.length) entry.more_level_qbs = moreQbs;
        // (round T3INTRO3) THUG1's career level of the load: its load_level's `CareerStartLevel level=<level_number>` (in
        // every mode - THUG.exe 0x00534A50 -> 0x00519EB0, the career module's +0x5C4), which its CareerLevelIs
        // (0x00534A80) answers by - the engine's state, set from the level structure (core ported_levels.ts)
        const careerLevel = portedLevels.structureCareerLevel(struct, levelsFile);
        if (careerLevel !== null) entry.source_career_level = careerLevel;
        manifest.levels.push(entry);
    }
    // (round PORTGAP 4: the game's state its levels' scripts read and change, once for them all - core takeStateGlobals)
    portedLevels.addStateGlobals(manifest, scriptPort.takeStateGlobals());
    portedLevels.writeManifest(path.join(out, portedLevels.MANIFEST), manifest);
    if (careerPre !== null)
        report.push(...writeCareer(careerPre, out, careerLevels, careerCuts?.newStory ?? null, args.thug2));
    if (port?.peds) {
        // (THUG1's own people the levels use: their models, animations and the profile / CAS additions - peds.json)
        report.push(port.peds.write(out));
        for (const [what, why] of [...port.peds.failures].sort())
            report.push(`  THUG1 ped not converted: ${what}: ${why}`);
    }
    if (port !== null) {
        // (round THUG1ALL: THUG1's own models for the objects THUG2 has none for, its skeletons THUG2 doesn't load, its
        // animals - thug1_models.ts, thug1_animals.ts)
        report.push(port.thug1Models.write(out));
        if (sounds !== null) report.push(sounds.write(out));
        const bytes = port.thug1Skeletons.write(out);
        report.push(`THUG1's own skeletons (THUG2 doesn't load them): ${port.thug1Skeletons.count()} (${bytes} bytes)`);
        for (const [what, why] of [...(port.animals?.failures ?? [])].sort())
            report.push(`  THUG1 animal not converted: ${what}: ${why}`);
    }
    // (round NETSCOPE: THUGPRO's edits in network games only - the same levels converted again as every other mode plays
    // them, --compat free-skate, their files the levels' own and those a network game has other its network variants -
    // core level_port/mode_layers.ts)
    if (args.compat === modeLayers.NETWORK_PROFILE && !args.oneView)
        modeLayers.networkLayer(fileURLToPath(import.meta.url), args.argv, out, report);
    // (port decision D-144: in the career every level exactly as THUG1's - none of the profile's edits: the story's
    // levels converted again with --compat none and the difference made the career's layer - core
    // level_port/career_source.ts. Only the story's levels: another level's name may differ without the profile)
    const story = careerPre !== null ? storyLevels(careerPre, careerLevels) : [];
    if (args.careerSource && story.length) {
        const positionals = new Set(args.levels.map((l) => l.toLowerCase()));
        const argv = args.argv.filter((a) => !positionals.has(a.toLowerCase()));
        careerSource.careerFromSource(
            fileURLToPath(import.meta.url),
            [...argv, "--career-level-names", args.compat, ...story.map((l) => l.code)],
            out,
            report,
        );
    }
    print(report.join("\n"));
    print(`wrote ${out} (${manifest.levels.length} levels)`);
    for (const line of staging.finish(out)) print(line);
}

// (round T1CUT) What the levels' careers need of the cutscenes.
export interface CareerCutscenes {
    thug2: ReadonlySet<string>; // THUG2's own cutscenes' names (lower case)
    callees: ReadonlySet<number>; // the career's scripts the cutscenes' scripts call
    newStory?: thug1NewStory.NewStory | null; // (round T1CUT2) the new story's start - its cinematics play cutscenes
}

// (round T1CUT2) THUG1's new story's start from its scripts and its start level's (the CAS room's create_pre_cas_menu).
function newStoryOf(
    args: Args,
    careerPre: string,
    structs: ReadonlyMap<string, Struct>,
): thug1NewStory.NewStory | null {
    const shared = thug1Career.careerSources(careerPre);
    const names = new Map<number, string>();
    for (const s of shared) for (const [k, v] of s.names) if (!names.has(k)) names.set(k, v);
    const first = thug1NewStory.newStoryOf(shared, null, names);
    if (first === null) return null;
    // (the start level's own script file: its CAS menu - the level of the start's load script)
    const code = LEVELS.map(([c]) => c).find((c) => loadOf(structs.get(c.toLowerCase())) === first.start);
    if (code === undefined) return first;
    const file = [...levelFiles(args, code)].find(([n]) => n.endsWith("_scripts.qb"))?.[1];
    return thug1NewStory.newStoryOf(
        shared,
        file === undefined ? null : new scriptPort.Source(file, thug1Port.LEVEL, true),
        names,
    );
}

// THUG1's cutscenes converted (thug1_cutscenes.ts) into <out>\cutscenes, their script files translated
// (thug1_career.ts cutsceneQb).
export function convertCutscenes(
    args: Args,
    port: thug1Port.Thug1Port,
    careerPre: string,
    loads: ReadonlyMap<number, string>,
    out: string,
    report: string[],
): CareerCutscenes {
    const thug2 = thug1Cutscenes.thug2Cutscenes(args.thug2);
    const callees = new Set<number>();
    const dir = path.join(path.dirname(path.dirname(careerPre)), "cutscenes");
    const bits = path.join(path.dirname(careerPre), "Bits.pre");
    const qTable = prx.find(bits, "anims\\standardkeyQ.bin");
    const tTable = prx.find(bits, "anims\\standardkeyT.bin");
    if (!fs.existsSync(dir) || qTable === null || tTable === null) {
        report.push(`cutscenes: THUG1's Data\\cutscenes or its standard key tables not found - none converted`);
        return { thug2, callees };
    }
    const totals = new Map<string, number>();
    const leftOut = new Map<string, number>();
    let written = 0;
    let empty = 0;
    // (round T1CUT2: their music - thug1_cutscenes.ts cutsceneStreams)
    const thug1Music = path.join(path.dirname(dir), "streams", "music");
    const thug2Music = path.join(args.thug2, "Data", "streams", "music");
    let streams = 0;
    const clashes: string[] = [];
    for (const file of fs.readdirSync(dir).sort()) {
        if (!/\.cut$/i.test(file)) continue;
        const data = fs.readFileSync(path.join(dir, file));
        const cut = file.slice(0, -".cut".length);
        if (!data.length) {
            empty++;
            continue;
        }
        const r = thug1Cutscenes.convertCutscene(data, {
            cut,
            skeletons: port.thug1Skeletons,
            qTable,
            tTable,
            translateQb: (qbData) => {
                const t = thug1Career.cutsceneQb(qbData, port, thug1Career.careerSources(careerPre), new Map(), loads);
                for (const c of t.callees) callees.add(c);
                for (const [k, v] of t.leftOut) leftOut.set(k, (leftOut.get(k) ?? 0) + v);
                for (const [k, v] of t.people) totals.set(k, (totals.get(k) ?? 0) + v);
                // (no globals: the scripts alone - a compiled file is its tokens and a 0x00 end)
                if (!t.globalsText.trim())
                    return { qb: scriptPort.appendScripts(Buffer.from([0]), t.scripts, t.names), report: [] };
                const work = fs.mkdtempSync(path.join(os.tmpdir(), "t1cut"));
                try {
                    const target = path.join(work, "cut.qb");
                    common.nsCompile(args.ns, t.globalsText, target);
                    return { qb: scriptPort.appendScripts(fs.readFileSync(target), t.scripts, t.names), report: [] };
                } finally {
                    fs.rmSync(work, { recursive: true, force: true });
                }
            },
        });
        for (const [k, v] of r.counts) totals.set(k, (totals.get(k) ?? 0) + v);
        report.push(...r.report.map((l) => `  ${l}`));
        const target = path.join(out, ...`${thug1Cutscenes.cutscenePath(cut, thug2)}.xbx`.split("\\"));
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, r.bundle);
        written++;
        const music = thug1Cutscenes.cutsceneStreams(cut, thug1Music, thug2Music);
        for (const m of music.streams) {
            const to = path.join(out, ...m.to.split("\\"));
            fs.mkdirSync(path.dirname(to), { recursive: true });
            fs.copyFileSync(m.from, to);
            streams++;
        }
        clashes.push(...music.clashes);
    }
    report.push(
        `cutscenes: ${streams} music streams (streams\\music)` +
            (clashes.length ? `; THUG2's own stream of the name kept, THUG1's left out: ${clashes.join(", ")}` : ""),
    );
    report.push(
        `cutscenes: ${written} converted (${empty} of THUG1's files empty); ${[...totals].map(([k, v]) => `${k} ${v}`).join(", ")}; ` +
            `career scripts they call: ${callees.size}; left out of their scripts: ${[...leftOut].map(([k, v]) => `${k} x${v}`).join(", ") || "nothing"}`,
    );
    return { thug2, callees };
}

// A THUG1 level structure's load script (Levels.qb load_script=Load_NJ), or null
function loadOf(struct: Struct | undefined): number | null {
    const load = struct?.get("load_script");
    return load instanceof Name ? load.value : null;
}

// (round THUG1CAREER) THUG1's level select's levels (gamemenu.qb)
function selectLevels(qbPre: string): thug1Career.SelectLevel[] {
    const menu = thug1Career.careerSources(qbPre).find((s) => s.label === thug1Career.LEVEL_SELECT_FILE);
    return menu === undefined ? [] : thug1Career.levelSelect(menu.globals, new Map(menu.names));
}

// (round THUG1CAREER) the converted levels the career plays: the story's (CHAPTER_LEVELS) in its order, then the level
// select's others (opened by their flags)
function storyLevels(
    qbPre: string,
    levels: readonly thug1Career.ConvertedCareerLevel[],
): thug1Career.ConvertedCareerLevel[] {
    const story = thug1Career.careerSources(qbPre).find((s) => s.label === thug1Career.STORY_FILE);
    if (story === undefined) return [];
    const byLoad = new Map(levels.map((l) => [l.thug1Load, l]));
    const order = thug1Career.storyOrder(story.globals, new Map(levels.map((l) => [l.thug1Load, l.name])));
    const loads = [...order.map(([load]) => load), ...flagLevels(qbPre, order).map((l) => l.load)];
    return loads.flatMap((load) => byLoad.get(load) ?? []);
}

// The level select's levels the story doesn't name (chapter_info.qb CHAPTER_LEVELS), in the level select's order
function flagLevels(qbPre: string, order: readonly [number, number][]): thug1Career.SelectLevel[] {
    const inStory = new Set(order.map(([load]) => load));
    return selectLevels(qbPre).filter((l) => !inStory.has(l.load));
}

// (round T1STORY) THUG1's new-story difficulty menu (skateshop.qb)
function difficultyOf(qbPre: string): thug1Career.Difficulty | null {
    const shop = thug1Career.careerSources(qbPre).find((s) => s.label === thug1Career.DIFFICULTY_FILE);
    return shop === undefined ? null : thug1Career.difficultyOf(shop);
}

// (round THUG1CAREER) careers/thug1.json: the story's levels in its order, the story from chapter_info.qb. Returns the
// report's lines.
function writeCareer(
    qbPre: string,
    out: string,
    levels: readonly thug1Career.ConvertedCareerLevel[],
    newStory: thug1NewStory.NewStory | null = null,
    thug2Dir = "",
): string[] {
    const story = thug1Career.careerSources(qbPre).find((s) => s.label === thug1Career.STORY_FILE);
    if (story === undefined) return [`career: no ${thug1Career.STORY_FILE} in qb.pre - careers/thug1.json not written`];
    const levelOf = new Map(levels.map((l) => [l.thug1Load, l.name]));
    const names = new Map(story.names);
    // (the story's completion scripts by their career names: renamed as the career's files are)
    const map = thug1Career.renames([story], names, 0, "");
    const order = thug1Career.storyOrder(story.globals, levelOf);
    const json = thug1Career.careerJson(
        order,
        levels,
        thug1Career.storyOf(story.globals, names, levelOf, map),
        [],
        flagLevels(qbPre, order),
        difficultyOf(qbPre),
        newStory,
        newStoryNames(qbPre),
    );
    fs.mkdirSync(path.join(out, "careers"), { recursive: true });
    // (round SRCDEFS) THUG1's scripts beside the career, as the game has them (qb.pre's .qb files, flat): the content
    // pipeline gives the career THUG1's own definition of every name its code reaches that THUG2 defines otherwise
    // (career_definitions.ts - its source layer). (round T1SKATER) They are the career's trick set's scripts: THUG1's
    // tricks, trick lists, key maps and its whole skater layer (tricks, grinds, bails, walking - career_tricks.ts), as
    // the THPS3 / THPS4 careers run their games' own.
    const staged = stageScripts(qbPre, path.join(out, "careers", SOURCE_SCRIPTS));
    json.trick_set = { scripts: SOURCE_SCRIPTS, source: "THUG1 Data\\pre\\qb.pre" };
    // (round T1PHYS, the user 2026-12-22) THUG1's skater physics - its physics.qb, staged beside the career as THPS3's
    // and THPS4's are - the career's `physics` (the content pipeline's career_physics.ts makes it the profile the engine
    // plays while the career runs: THUG1's wallplant, point rail, bash and ground-stick values in place of THUG2's).
    // No engine differences named: none of THUG1's code has been found to differ from THUG2's yet.
    const physics = path.join(out, "careers", SOURCE_SCRIPTS, PHYSICS_QB);
    if (!fs.existsSync(physics)) throw new Error(`qb.pre: no ${PHYSICS_QB}`);
    fs.copyFileSync(physics, path.join(out, "careers", PHYSICS_FILE));
    json.physics = { qb: PHYSICS_FILE, source: `THUG1 Data\\pre\\qb.pre ${PHYSICS_QB}` };
    // (round T1MUSIC) THUG1's soundtrack: its songs into streams\music, the career's playlist (thug1_music.ts)
    const musicReport: string[] = [];
    const songs = thug1Music.writeMusic(
        thug1Career.careerSources(qbPre),
        path.join(path.dirname(path.dirname(qbPre)), "streams", "music"),
        out,
        musicReport,
    );
    if (songs.length) json.music = songs;
    // (round T1NJGOALS) THUG1's streams - its goal givers' speech above all: the career's stream pack (thug1_streams.ts)
    musicReport.push(...thug1Streams.writeStreams(path.dirname(path.dirname(qbPre)), thug2Dir, out));
    fs.writeFileSync(path.join(out, "careers", `${thug1Career.CAREER_ID}.json`), `${JSON.stringify(json, null, 2)}\n`);
    const goals = levels.reduce((a, l) => a + l.result.goals.length, 0);
    return [
        `career: careers/${thug1Career.CAREER_ID}.json - ${(json.levels as unknown[]).length} levels, ${goals} goals, ` +
            `${(json.left_out as unknown[]).length} left_out entries, ` +
            `${(json.thug2_resolved as { count: number }).count} THUG1 names reached resolving to THUG2's; ` +
            `${staged} THUG1 script files staged in careers/${SOURCE_SCRIPTS}`,
        ...musicReport,
    ];
}

// (round T1CUT2) THUG1's script files' names (the new story's global and scripts by name)
function newStoryNames(qbPre: string): Map<number, string> {
    const names = new Map<number, string>();
    for (const s of thug1Career.careerSources(qbPre)) for (const [k, v] of s.names) if (!names.has(k)) names.set(k, v);
    return names;
}

// (round SRCDEFS) The careers folder's folder of THUG1's scripts.
export const SOURCE_SCRIPTS = "thug1_scripts";
// (round T1PHYS) THUG1's physics.qb (staged among SOURCE_SCRIPTS) and the career's copy of it, its `physics`.
export const PHYSICS_QB = "physics.qb";
export const PHYSICS_FILE = "thug1_physics.qb";

// THUG1's script files (qb.pre's .qb, by their file names - qb.pre names each once) into `folder`, as they are. Returns
// how many.
export function stageScripts(qbPre: string, folder: string): number {
    fs.rmSync(folder, { recursive: true, force: true });
    fs.mkdirSync(folder, { recursive: true });
    let count = 0;
    const seen = new Set<string>();
    for (const [name, data] of prx.entries(qbPre, (n) => n.toLowerCase().endsWith(".qb"))) {
        const file = path.basename(name.replaceAll("\\", "/"));
        if (seen.has(file.toLowerCase())) throw new Error(`qb.pre: two script files named ${file}`);
        seen.add(file.toLowerCase());
        fs.writeFileSync(path.join(folder, file), data);
        count++;
    }
    return count;
}

// --- self-check -------------------------------------------------------------------------------------------------

// THUG2's own skins the self-check writes again (a single-mesh head; a torso whose first index list is in the
// exporter's whole-sector numbering), under Data\models.
export const SKIN_CHECKS = [
    "Ped_Male\\Australia\\Ped_M_AU_Head01.skin.xbx",
    "Ped_Male\\Australia\\Ped_M_AU_Torso05.skin.xbx",
];

export function cmdSelfcheck(args: Args): number {
    const pre = path.join(args.thug2, "Data", "pre");
    let [checked, failures] = common.thug2RoundTrips(pre, [
        "LAscn.prx",
        "LAcol.prx",
        "TestLevelscn.prx",
        "TestLevelcol.prx",
        ...args.extra,
    ]);
    // THUG2's own ped skins written again by the skinned-mesh writer from what its reader makes of them
    // (thug2_scene.rewriteSkin): byte-identical.
    for (const skin of SKIN_CHECKS) {
        const file = path.join(args.thug2, "Data", "models", ...skin.split(/[\\/]/));
        try {
            const data = fs.readFileSync(file);
            const again = thug2Scene.writeScene(thug2Scene.rewriteSkin(thug2Scene.readScene(data, skin)));
            if (!again.equals(data)) throw new FormatError("not the same written again");
            checked += 1;
            print(`ok   ${skin}: written again byte-identical`);
        } catch (e) {
            if (
                !(e instanceof FormatError || e instanceof RangeError || (e as NodeJS.ErrnoException).code === "ENOENT")
            )
                throw e;
            print(`FAIL ${skin}: ${(e as Error).message}`);
            failures += 1;
        }
    }
    const thug1Pre = path.join(resolveInstall(args.thug1, "thug1"), "Data", "pre");
    // THUG1's ped skins (the <LV>ped.pre archives): to THUG2's form on a 55-bone skeleton, and that read back and
    // written again the same.
    const skins = new Set<string>();
    for (const archive of fs.readdirSync(thug1Pre).sort()) {
        if (!archive.toLowerCase().endsWith("ped.pre")) continue;
        const isSkin = (n: string): boolean => n.toLowerCase().endsWith(".skin.xbx") && !skins.has(n.toLowerCase());
        for (const [name, data] of prx.entries(path.join(thug1Pre, archive), isSkin)) {
            skins.add(name.toLowerCase());
            try {
                const out = thug2Scene.writeScene(thug1.toThug2Skin(thug1.readScene(data, name), name, 55));
                const again = thug2Scene.writeScene(thug2Scene.rewriteSkin(thug2Scene.readScene(out, name)));
                if (!again.equals(out)) throw new FormatError("the THUG2 skin isn't the same written again");
                checked += 1;
            } catch (e) {
                if (!(e instanceof FormatError || e instanceof RangeError)) throw e;
                print(`FAIL ${archive} ${name}: ${e.message}`);
                failures += 1;
            }
        }
    }
    print(`ok   ${skins.size} THUG1 ped skins made THUG2's`);
    // THUG1's animations with their standard-key table keys written out (thug1.untableAnim): every one, and the
    // result has none left (written out again: the same bytes).
    const bits = path.join(thug1Pre, "Bits.pre");
    const qTable = prx.find(bits, "anims\\standardkeyQ.bin");
    const tTable = prx.find(bits, "anims\\standardkeyT.bin");
    if (qTable === null || tTable === null) {
        print(`FAIL ${bits}: no standard key tables`);
        failures += 1;
    } else {
        const anims = new Set<string>();
        for (const archive of fs.readdirSync(thug1Pre).sort()) {
            if (!archive.toLowerCase().endsWith(".pre")) continue;
            // (the objects' animations: anims\...; the levels' cameras are float-key animations copied as they are -
            // thug1_cameras.ts)
            const isAnim = (n: string): boolean => /^anims[\\/].*\.ska\.xbx$/i.test(n) && !anims.has(n.toLowerCase());
            for (const [name, data] of prx.entries(path.join(thug1Pre, archive), isAnim)) {
                anims.add(name.toLowerCase());
                try {
                    const out = thug1.untableAnim(data, qTable, tTable, name);
                    if (!thug1.untableAnim(out, qTable, tTable, name).equals(out))
                        throw new FormatError("table keys left");
                    checked += 1;
                } catch (e) {
                    if (!(e instanceof FormatError || e instanceof RangeError)) throw e;
                    print(`FAIL ${archive} ${name}: ${e.message}`);
                    failures += 1;
                }
            }
        }
        print(`ok   ${anims.size} THUG1 animations' table keys written out`);
    }
    // Every level file of every THUG1 level archive (scenes, textures, collision, the levels' qb files).
    for (const archive of fs.readdirSync(thug1Pre).sort()) {
        const lowArchive = archive.toLowerCase();
        if (!lowArchive.endsWith(".pre") || lowArchive === "qb.pre") continue;
        const inLevels = (n: string): boolean => n.toLowerCase().replaceAll("/", "\\").startsWith("levels\\");
        for (const [name, data] of prx.entries(path.join(thug1Pre, archive), inLevels)) {
            const low = name.toLowerCase();
            let what: string;
            try {
                if (low.endsWith(".scn.xbx")) {
                    const s = thug1.readScene(data, name);
                    what = `${s.materials.length} materials, ${s.sectors.length} sectors`;
                } else if (low.endsWith(".col.xbx")) {
                    const c = thug1.readCol(data, name);
                    for (const o of c.objects) thug1.checkTree(o, name);
                    what = `${c.objects.length} objects`;
                } else if (low.endsWith(".tex.xbx")) {
                    const t = tex.readTex(data, name);
                    if (!tex.writeTex(t).equals(data)) throw new FormatError("not the same written again");
                    what = `${t.textures.length} textures`;
                } else if (low.endsWith(".qb")) {
                    const q = new qb.QbFile(data, name, true);
                    what = `${q.globals.length} globals`;
                } else {
                    continue;
                }
            } catch (e) {
                // (Python's FormatError, ValueError, IndexError)
                if (!(e instanceof FormatError || e instanceof RangeError)) throw e;
                print(`FAIL ${archive} ${name}: ${e.message}`);
                failures += 1;
                continue;
            }
            checked += 1;
            print(`ok   ${archive} ${name}: ${what}`);
        }
    }
    print(`${checked} files checked, ${failures} failures`);
    return failures ? 1 : 0;
}

export function main(argv: readonly string[] = process.argv.slice(2)): number {
    const parsed = parseConverterArgs(
        "thug1_levels.ts",
        ["convert", "selfcheck"],
        {
            thug2: { kind: "string", default: "C:\\Games\\THUG2\\Game" },
            thug1: { kind: "string", default: "C:\\Games\\THUG1" },
            out: { kind: "string" },
            ns: { kind: "string", default: "" },
            static: { kind: "flag" },
            extra: { kind: "list" },
            // compatibility profile (thug2-thugpro-compat/profile.ts): thugpro (default), free-skate, identity or none
            compat: { kind: "string", default: "thugpro" },
            "legacy-names": { kind: "flag" }, // thug1_<code> for every level, as before
            // what is new in THUGPRO (thugpro_new: TPN-THUG1-1 ... TPN-THUG1-4) is read from its install; --no-thugpro-new leaves
            // it out (the hand edits TP-30 ... TP-39 stay)
            thugpro: { kind: "string", default: path.join(process.env.LOCALAPPDATA ?? "", "THUG Pro") },
            "no-thugpro-new": { kind: "flag" },
            // our own changes that THUG2 doesn't need to load the level off (port_changes.ts)
            "no-port-changes": { kind: "flag" },
            // THUG2's people on THUG1's peds' places (THPS6_human, THUG2 profiles), not THUG1's own (thug1_peds.ts)
            "thug2-peds": { kind: "flag" },
            // (round THUG1CAREER) no THUG1 story career; no D-144 source conversion for it
            "no-career": { kind: "flag" },
            "no-career-source": { kind: "flag" },
            "one-view": { kind: "flag" },
            "career-level-names": { kind: "string" },
        },
        argv,
    );
    const args: Args = {
        command: parsed.command,
        levels: parsed.positionals,
        thug2: parsed.strings.get("thug2")!,
        thug1: parsed.strings.get("thug1")!,
        out: parsed.strings.get("out"),
        ns: parsed.strings.get("ns")!,
        static: parsed.flags.get("static")!,
        extra: parsed.lists.get("extra")!,
        compat: parsed.strings.get("compat")!,
        legacyNames: parsed.flags.get("legacy-names")!,
        thugpro: parsed.strings.get("thugpro")!,
        noThugproNew: parsed.flags.get("no-thugpro-new")!,
        noPortChanges: parsed.flags.get("no-port-changes")!,
        thug2Peds: parsed.flags.get("thug2-peds")!,
        noCareer: parsed.flags.get("no-career")!,
        careerSource:
            parsed.strings.get("compat") === modeLayers.NETWORK_PROFILE && !parsed.flags.get("no-career-source"),
        oneView: parsed.flags.get("one-view")!,
        careerLevelNames: parsed.strings.get("career-level-names") ?? null,
        argv: [...argv],
    };
    if (!(compat.PROFILES as readonly string[]).includes(args.compat)) {
        process.stderr.write(
            `thug1_levels.ts: error: argument --compat: invalid choice: '${args.compat}' (choose from ${compat.PROFILES.join(", ")})\n`,
        );
        exitWith(2);
    }
    // (the install root or the game folder itself: C:\Games\THUG2 -> C:\Games\THUG2\Game - thug2-level-converter-core/lib/install.ts)
    args.thug2 = resolveInstall(args.thug2, "thug2");
    if (args.command === "selfcheck") return cmdSelfcheck(args);
    cmdConvert(args);
    return 0;
}

if (isMain(import.meta.url)) await runMain(() => main());
