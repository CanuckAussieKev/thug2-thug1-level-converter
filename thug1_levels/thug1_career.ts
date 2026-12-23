// NOT ORIGINAL - THUG1's story mode as a ported career (round THUG1CAREER: the converter's skeleton). The career's
// framework is the decomp's (careers/<id>.json, each level's career .qb loaded only in the career, PortedCareer_*); this
// module writes THUG1's part of it from THUG1's own data:
//   careers/thug1.json  the story levels in the story's order (scripts\game\menu\chapter_info.qb CHAPTER_LEVELS), their
//                       goals (every goal `<LV>_Goals` registers), the story itself - CHAPTER_GOALS and the tables
//                       beside it, as data (`story`) -, flow "story", script_prefix, left_out;
//   levels\<l>\<l>_career.qb
//                       THUG1's nodes the free-skate level hasn't (its goal nodes - GenericNodes -, the goal peds and
//                       objects; Links as names), `<l>_career_goals` (THUG1's `<LV>_Goals`, whole) and every script it
//                       reaches, translated: the level's own and THUG1's goal-system files (goal_utilities, goals\*,
//                       chapter_info, chapter_menu, select_sponsor, cutscene, minigames\*...), which are renamed with
//                       PREFIX (their scripts and globals - THUG2 has its own of most of those names).
// THUG1's commands the framework has are its (STORY_EDITS: THUG1's global flags as the career's flags, its cash, its
// career-mode tests); THUG1's chapter / stage commands wait for the story engine (round T1STORY) and are counted.
// Nothing of either game is stored: everything is read from the user's installs each time.

import * as nodes from "thug2-level-converter-core/level_port/nodes.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import * as thug1Cutscenes from "./thug1_cutscenes.ts";
import * as thug1NewStory from "./thug1_new_story.ts";
import * as thug1Port from "./thug1_port.ts";

export const CAREER_ID = thug1Port.CAREER_ID;
export const PREFIX = "thug1_";
// THUG1's story layer: the goal system (goal_utilities, goals\goal_*), the story's tables and stage scripts
// (chapter_info), its menus (chapter_menu, game_progress_menu, select_sponsor, mapguy), cutscenes (cutscene,
// cutscenemenu) and minigames (minigames\minigame_*) - the survey's story files (thug1-campaign-survey 1). Their names
// take PREFIX in the career.
export const CAREER_FILE =
    /^(goal_.*|chapter_info|chapter_menu|game_progress_menu|select_sponsor|mapguy|cutscene|cutscenemenu|minigame_.*)\.qb$/i;
export const STORY_FILE = "chapter_info.qb";
// THUG1's level select (gamemenu.qb level_select_menu_level_info): each level's name as the player saw it, and the
// global flag that opens it - the story's levels open by their chapters, the others (Hotter Than Hell: the story's end,
// chapter_info.qb HI_Endgame_show_messages_spawned; the classic levels: goal_oldskool.qb) by their flag
export const LEVEL_SELECT_FILE = "gamemenu.qb";
const LEVEL_SELECT = checksum("level_select_menu_level_info");
const DEVKIT_ONLY = checksum("DEVKIT_ONLY");

export interface SelectLevel {
    load: number; // its load script (load_fl)
    text: string; // "Tampa"
    flag: string; // LEVEL_UNLOCKED_FL
}

export function levelSelect(
    globals: ReadonlyMap<number, qb.QbValue>,
    names: ReadonlyMap<number, string>,
): SelectLevel[] {
    const list = globals.get(LEVEL_SELECT);
    const out: SelectLevel[] = [];
    for (const l of Array.isArray(list) ? list : []) {
        if (!(l instanceof Struct)) continue;
        if (l.entries.some(([k, v]) => k === null && v instanceof Name && v.value === DEVKIT_ONLY)) continue;
        const load = l.get("level");
        const text = l.get("text");
        const flag = l.get("flag");
        if (!(load instanceof Name) || typeof text !== "string" || !(flag instanceof Name)) continue;
        out.push({ load: load.value, text, flag: qb.nameText(flag.value, names) });
    }
    return out;
}

// THUG1's commands as the framework's (the decomp's src/game/skate/ported_career.h): its global flags are the career's
// own flags by name (THUG1's numbers aren't THUG2's - global_flags.qb), its cash the career's.
export const STORY_EDITS: ReadonlyMap<number, string> = new Map([
    [checksum("GetGlobalFlag"), "PortedCareer_GetFlag"],
    [checksum("SetGlobalFlag"), "PortedCareer_SetFlag"],
    [checksum("UnSetGlobalFlag"), "PortedCareer_UnSetFlag"],
    // (round T1BRING) THUG1's level flags - one bit of the level played, FLAG_SPIN & co: THUG2's commands of these names
    // index its own career's level table, which a ported level hasn't (FLAG_NY_JPIN_INSIDE_BOT crashed Manhattan) - the
    // career's, per level (the decomp's ported_career.cpp). One checksum for both spellings, UnsetFlag / UnSetFlag.
    [checksum("SetFlag"), "PortedCareer_SetLevelFlag"],
    [checksum("UnSetFlag"), "PortedCareer_UnSetLevelFlag"],
    [checksum("GetFlag"), "PortedCareer_GetLevelFlag"],
    [checksum("GoalManager_AddCash"), "PortedCareer_AddCash"],
    [checksum("GoalManager_GetCash"), "PortedCareer_GetCash"],
    [checksum("GoalManager_SpendCash"), "PortedCareer_SpendCash"],
    // (round T1STORY) THUG1's chapter / stage commands - THUG2's of these names do nothing (the decomp's
    // command_table.cpp): the story engine's, THUG1's own (the decomp's game/skate/ported_career_story.h)
    [checksum("GoalManager_GetCurrentChapterAndStage"), "PortedCareer_GetChapterAndStage"],
    [checksum("GoalManager_SetCurrentChapterAndStage"), "PortedCareer_SetChapterAndStage"],
    [checksum("GoalManager_SetGoalChaptersAndStages"), "PortedCareer_SetGoalChaptersAndStages"],
    [checksum("GoalManager_AdvanceStage"), "PortedCareer_AdvanceStage"],
    [checksum("GoalManager_RunLastStageScript"), "PortedCareer_RunLastStageScript"],
    [checksum("GoalManager_RestartStage"), "PortedCareer_RestartStage"],
    [checksum("GoalManager_GetActiveGoalId"), "PortedCareer_GetActiveGoalId"],
]);
export const PROVIDED: readonly number[] = [...new Set(STORY_EDITS.values())].map(checksum);

// THUG1's goal manager commands the career keeps under THUG2's names (round T1STORY): THUG2's do what THUG1's did - the
// difficulty level by game mode, the sponsor, the team (THUG.exe 0x004EED20 / 0x004EECD0 and the team / sponsor
// commands against the decomp's goal_manager_cfuncs3.cpp) - on the goal manager's state the career keeps as its own
// (the decomp's ported_career.cpp Progress: THUG2's put aside while the career runs). Counted in the report.
export const STORY_COMMANDS: readonly string[] = [
    "GoalManager_SetDifficultyLevel",
    "GoalManager_GetDifficultyLevel",
    "GoalManager_SetSponsor",
    "GoalManager_GetSponsor",
    "GoalManager_GetTeam",
    "GoalManager_SetTeamMember",
    "GoalManager_KillTeamMembers",
    "GoalManager_SetTeamName",
];

// (round T1GAP6) THUG1's script files the career doesn't bring scripts from, though its code reaches them: the statements
// that call them stay left out, as before the round (the career brings every other qb.pre file's scripts it reaches).
// Each is a port decision the user hasn't made yet (docs/port-decisions.md): THUG1's menus, themes and board shop are
// the new front end's in the ported career (memory "new UI only"). (Round T1BRING: THUG1's time-of-day and level-light
// scripts, timeofday.qb and levels.qb, are brought like any other file - the career's scripts call THUG2's own engine
// commands with the source's values, as THUG1's did.)
export const CAREER_UNBROUGHT_FILES: ReadonlyMap<string, string> = new Map([
    ["gamemenu.qb", "THUG1's menus (the new front end's)"],
    ["themes.qb", "THUG1's interface themes (the new front end's skin)"],
    ["sprites.qb", "THUG1's board shop sprites (the new front end's)"],
]);

// Whether the career brings the scripts it reaches from THUG1's script file `label`: the shared files, the story files
// (CAREER_FILE) and (round T1GAP6) every other file of qb.pre - the skater's own are the skater layer's, CAREER_UNBROUGHT_FILES
// are the user's to decide. A script the career's code reaches that only THUG1 defines is brought, not left out with the
// statements that call it (SK5_WinCurrentGoal, which sk4_scripts.qb defines, was: the goals that end with it never ended).
export function careerBrings(label: string): boolean {
    return (
        thug1Port.SHARED_SOURCES.includes(label) ||
        CAREER_FILE.test(label) ||
        (label.endsWith(".qb") && !scriptPort.SKATER_FILES.test(label) && !CAREER_UNBROUGHT_FILES.has(label))
    );
}

// THUG1's commands left out of the career for now, each with the round that brings it.
export const CAREER_LEFT_OUT: ReadonlyMap<string, string> = new Map([
    ["PlayMovie_ChapterMovie", "T1CUT"],
    // (round T1CUT2) THUG1's new story switched game modes around its start (skateshop.qb story_options_change_level:
    // free skate in the CAS room; edit_skater.qb end_intro_2: career for New Jersey); the career is one mode, its own,
    // throughout - its start level has no goals, as THUG1's free skate there had none
    ["SetGameType", "the ported career's own mode throughout (round T1CUT2)"],
    ["SetCurrentGameType", "the ported career's own mode throughout (round T1CUT2)"],
    // (THUG1's level flags - SetFlag / UnsetFlag / GetFlag - are the career's own since round T1BRING: STORY_EDITS)
    ["IsFlagSet", "T1STORY"],
    ["UnlockLevel", "T1STORY"],
    // (round T1PAUSE) THUG1's CAS room's startup opens Face Mapping when goto_face_menu is set (CAS_BEDROOM_scripts.qb
    // cas_bedroom_Startup) - set only by the Xbox's Face Mapping item; THUG1's PC build never offers it (the lead,
    // round T1CAS: Face Mapping is Xbox-only, left out as the PC original). Its menus are THUG1's whole edit_skater.qb
    // screens, whose names are THUG2's start files' too.
    ["launch_face_menu", "Face Mapping: Xbox-only in THUG1 - its PC build never reaches it (round T1CAS)"],
]);
export const CAREER_LEFT_OUT_PREFIXES = ["CS_"];
// (by name without regard to case: THUG1's scripts spell UnsetFlag / UnSetFlag both ways - one checksum)
const LEFT_OUT_LOWER = new Map([...CAREER_LEFT_OUT].map(([k, v]) => [k.toLowerCase(), v]));

// script_port's left-out commands the career keeps: the goals' own (freezing the skater for an intro, panels, cameras,
// speech boxes, kills), THUG2's commands of the names THUG1's goal system calls; and THUG1's own of free skate's.
export const CAREER_KEPT_IN = [
    ...thug1Port.KEPT_IN,
    "MakeSkaterGoto",
    "create_speech_box",
    "PauseSkaters",
    "UnPauseSkaters",
    "DisablePlayerInput",
    "EnablePlayerInput",
    "PauseGame",
    "UnPauseGame",
    "LaunchPanelMessage",
    "PlaySkaterCamAnim",
    "KillSkaterCamAnim",
    "SetSkaterCamAnimSkippable",
    "restore_start_key_binding",
    "Vibrate",
    "DoFlash",
    "SetMusicVolume",
    "KillSkater",
    "SK3_KillSkater",
    "SK3_KillSkater_Water",
    "SetState",
    "SpawnSkaterScript",
    "level_select_change_level",
    // (round T1BRING) THUG1's level-light script (levels.qb set_level_lights, which its time-of-day script_change_tod calls at
    // every change) sets the light's modulation factors with the rest of the level's lights: THUG2's command of the name
    // takes the same parameters (0x00446000)
    "SetDynamicLightModulationFactor",
];

// The node classes the career brings (THUG1's nodes the free-skate level hasn't): its goal nodes (GenericNodes) and the
// objects - made as the free-skate port makes them (thug1_port.ts NodePass).
const CAREER_CLASSES: ReadonlySet<string> = new Set([
    "genericnode",
    "gameobject",
    "pedestrian",
    "vehicle",
    "waypoint",
    "levelobject",
    "particleobject",
]);

// --- THUG1's script files -----------------------------------------------------------------------------------------

// THUG1's qb.pre files, read again for the career (fresh sources: the renames change them), by label.
export function careerSources(qbPre: string): scriptPort.Source[] {
    const out: scriptPort.Source[] = [];
    for (const [name, data] of prx.entries(qbPre, (n) => n.toLowerCase().endsWith(".qb"))) {
        const label = name.replaceAll("/", "\\").split("\\").pop()!.toLowerCase();
        try {
            out.push(new scriptPort.Source(data, label, true));
        } catch (e) {
            if (!(e instanceof RangeError)) throw e;
        }
    }
    return out;
}

// The renames: every script and global a story file (CAREER_FILE) defines -> PREFIX + its name; the level's goals
// script -> the career's.
export function renames(
    sources: readonly scriptPort.Source[],
    names: Map<number, string>,
    goalsScript: number,
    careerGoals: string,
): Map<number, number> {
    const out = new Map<number, number>();
    const add = (from: number, to: string): void => {
        const value = checksum(to);
        out.set(from, value);
        names.set(value, to);
    };
    for (const s of sources) {
        if (!CAREER_FILE.test(s.label)) continue;
        for (const name of [...s.scripts.keys(), ...s.globals.keys()]) {
            const text = s.names.get(name) ?? names.get(name);
            if (text === undefined || out.has(name)) continue;
            add(name, PREFIX + text);
        }
    }
    if (careerGoals) add(goalsScript, careerGoals);
    return out;
}

const CHANGE = checksum("change");
const ARG = 0x2d; // `<name>`: a parameter, never a script or global

// A name token's renamed value, or null to keep it: a parameter's key (`key = ...`) and a parameter (`<name>`) stay; the
// global `change` writes is renamed.
export function renamedAt(body: readonly scriptPort.Tok[], k: number, map: ReadonlyMap<number, number>): number | null {
    const tok = body[k]!;
    const value = tok.name();
    if (value === null || !map.has(value)) return null;
    if (body[k - 1]?.t === ARG) return null;
    if (body[k + 1]?.t === 0x07 && body[k - 1]?.name() !== CHANGE) return null;
    return map.get(value)!;
}

export function renamedValue(value: qb.QbValue, map: ReadonlyMap<number, number>): qb.QbValue {
    if (value instanceof Name) return map.has(value.value) ? new Name(map.get(value.value)!) : value;
    if (Array.isArray(value)) return value.map((v) => renamedValue(v, map));
    if (value instanceof Struct) return new Struct(value.entries.map(([k, v]): qb.Entry => [k, renamedValue(v, map)]));
    return value;
}

// The source with the renames made (its scripts' names, the names its scripts and globals use).
export function renamedSource(source: scriptPort.Source, map: ReadonlyMap<number, number>): scriptPort.Source {
    const scripts = new Map<number, scriptPort.Tok[]>();
    for (const [name, body] of source.scripts) {
        const toks = body.map((tok, k) => {
            const to = renamedAt(body, k, map);
            return to === null ? tok : scriptPort.nameTok(to, tok.i);
        });
        scripts.set(map.get(name) ?? name, toks);
    }
    const globals = new Map<number, qb.QbValue>();
    for (const [name, value] of source.globals) globals.set(map.get(name) ?? name, renamedValue(value, map));
    source.scripts.clear();
    for (const [k, v] of scripts) source.scripts.set(k, v);
    source.globals.clear();
    for (const [k, v] of globals) source.globals.set(k, v);
    return source;
}

const GAME_MODE_EQUALS = checksum("GameModeEquals");
const IS_CAREER = checksum("is_career");
const IS_PORTED_CAREER = checksum("is_ported_career");

// STORY_EDITS made in a source's scripts, and THUG1's career-mode tests the ported career's (`GameModeEquals is_career`
// -> is_ported_career: the career runs in the framework's mode, whose is_career is 0 - THUG2's own story machinery must
// not run). Returns how many tokens changed.
export function storyEdits(source: scriptPort.Source, names: Map<number, string>): number {
    let changed = 0;
    for (const body of source.scripts.values()) {
        for (let k = 0; k < body.length; k++) {
            const tok = body[k]!;
            const value = tok.name();
            if (value === null || body[k + 1]?.t === 0x07) continue;
            const edit = STORY_EDITS.get(value);
            if (edit !== undefined) {
                names.set(checksum(edit), edit);
                body[k] = scriptPort.nameTok(checksum(edit), tok.i);
                changed++;
            } else if (value === IS_CAREER && body[k - 1]?.name() === GAME_MODE_EQUALS) {
                names.set(IS_PORTED_CAREER, "is_ported_career");
                body[k] = scriptPort.nameTok(IS_PORTED_CAREER, tok.i);
                changed++;
            }
        }
    }
    return changed;
}

// (round T1CUT) THUG1's cutscenes where the converter writes them (thug1_cutscenes.ts cutscenePath): a PlayCutscene's
// name="cutscenes\\<name>.cut" of a name THUG2's data has too -> "cutscenes\\thug1\\<name>.cut". The name the
// cutscene's scripts and globals are found by (<name>_params, CutKey_<name>_<frame>: the file's name) stays THUG1's.
const PLAY_CUTSCENE = checksum("PlayCutscene");
const NAME_KEY = checksum("name");
export function cutscenePath(path: string, thug2: ReadonlySet<string>): string {
    const m = /^cutscenes[\\/]([^\\/]+)\.cut$/i.exec(path);
    return m === null ? path : thug1Cutscenes.cutscenePath(m[1]!, thug2);
}
export function cutsceneEdits(source: scriptPort.Source, thug2: ReadonlySet<string>): number {
    let changed = 0;
    for (const body of source.scripts.values()) {
        for (let k = 0; k < body.length; k++) {
            if (body[k]!.name() !== PLAY_CUTSCENE) continue;
            for (let j = k + 1; j + 2 < body.length && body[j]!.t !== 0x01 && body[j]!.t !== 0x02; j++) {
                const value = body[j + 2]!;
                if (body[j]!.name() !== NAME_KEY || body[j + 1]!.t !== 0x07 || value.t !== STRING) continue;
                const text = stringOf(value);
                if (text === null) break;
                const moved = cutscenePath(text, thug2);
                if (moved !== text) {
                    body[j + 2] = new scriptPort.Tok(STRING, Buffer.from(`${moved}\0`, "latin1"), value.i);
                    changed++;
                }
                break;
            }
        }
    }
    return changed;
}

// --- goals --------------------------------------------------------------------------------------------------------

const GOAL_TYPE = checksum("goal_type");
const VERSION = checksum("version");
const STRING = 0x1b;

function stringOf(tok: scriptPort.Tok | undefined): string | null {
    if (tok === undefined || tok.t !== STRING) return null;
    const end = tok.p.indexOf(0);
    return tok.p.subarray(0, end < 0 ? tok.p.length : end).toString("latin1");
}

// A goal template's goal type (goal_utilities.qb AddGoal_<kind>: `GoalManager_CreateGoalName goal_type=...`, the type
// made `FormatText TextName=goal_type "Collect%v" v=<version>` when the call gives a version, else `<goal_type> =
// "Collect"` / the literal): [the type without a version, whether a version is added], or null when the script isn't
// one.
export function goalTypeOf(body: readonly scriptPort.Tok[]): [string, boolean] | null {
    if (!body.some((t) => t.name() === checksum("GoalManager_CreateGoalName"))) return null;
    let versioned: string | null = null;
    let plain: string | null = null;
    body.forEach((t, k) => {
        if (t.name() !== GOAL_TYPE) return;
        // (`FormatText TextName=goal_type "Collect%v" ...`: the string right after the name; `<goal_type> = "Collect"`
        // / `goal_type="Collect2"`: after the =)
        const formatted = stringOf(body[k + 1]);
        if (formatted?.includes("%v")) versioned ??= formatted.replace("%v", "");
        const assigned = body[k + 1]?.t === 0x07 ? stringOf(body[k + 2]) : null;
        if (assigned !== null && !assigned.includes("%v")) plain ??= assigned;
    });
    if (versioned !== null) return [versioned, true];
    return plain === null ? null : [plain, false];
}

// The version a goal template's call gives (`AddGoal_Collect { ... Version=5 ... }`, at the call's top level), or null.
export function callVersion(body: readonly scriptPort.Tok[], at: number): number | null {
    let depth = 0;
    for (let k = at + 1; k < body.length; k++) {
        const t = body[k]!;
        if (t.t === 0x03 || t.t === 0x05) depth++;
        else if (t.t === 0x04 || t.t === 0x06) {
            depth--;
            if (depth <= 0) return null;
        } else if (depth <= 1 && t.name() === VERSION && body[k + 1]?.t === 0x07 && body[k + 2]?.t === 0x17) {
            return body[k + 2]!.p.readInt32LE(0);
        } else if (depth === 0 && scriptPort.EOL.includes(t.t)) {
            // (the call's structure may start on the next line)
            let j = k + 1;
            while (j < body.length && scriptPort.EOL.includes(body[j]!.t)) j++;
            if (body[j]?.t !== 0x03) return null;
            k = j - 1;
        }
    }
    return null;
}

// The goals `goalsScript` registers: every goal template call it makes, directly or through the scripts of the level's
// files it calls (each once). Their ids as THUG2's GoalManager_CreateGoalName makes them: <level>_goal_<type>.
export function goalIds(
    goalsScript: number,
    levelScripts: ReadonlyMap<number, readonly scriptPort.Tok[]>,
    templates: ReadonlyMap<number, [string, boolean]>,
    level: string,
): string[] {
    const out: string[] = [];
    const seen = new Set<number>();
    const visit = (script: number): void => {
        if (seen.has(script)) return;
        seen.add(script);
        const body = levelScripts.get(script) ?? [];
        body.forEach((t, k) => {
            const name = t.name();
            if (name === null || body[k + 1]?.t === 0x07) return;
            const template = templates.get(name);
            if (template !== undefined) {
                const [type, versioned] = template;
                const version = versioned ? callVersion(body, k) : null;
                out.push(`${level}_goal_${(type + (version ?? "")).toLowerCase()}`);
            } else if (levelScripts.has(name)) visit(name);
        });
    };
    visit(goalsScript);
    return [...new Set(out)];
}

// --- the story ----------------------------------------------------------------------------------------------------

export interface StoryGoal {
    text: string;
    goal?: string;
    final?: boolean;
    extra?: Record<string, unknown>;
}
export interface StoryStage {
    needed: number;
    tod: string | null;
    completion_script: string | null;
    goals: StoryGoal[];
}
export interface StoryChapter {
    title: string;
    description: string;
    level: string | null;
    level_title: string;
    num: number;
    open: boolean;
    stages: StoryStage[];
}
export interface Story {
    chapters: StoryChapter[];
    level_chapter: Record<string, number>;
    total_goals: number;
    tables: Record<string, string>;
    // (round T1STORY) the story's chapter menu - THUG1's pause menu VIEW GOALS (gamemenu.qb: `make_sprite_menu_item
    // text="View Goals" id=menu_chapters pad_choose_script=create_chapter_menu`) and the chapter it shows
    // (chapter_menu.qb's current_chapter, 1 the first), under their career names
    menu?: { script: string; chapter: string };
    source: string;
}

const FINAL = checksum("final"); // (a stage's last goal: CHAPTER_GOALS' `final` flag)

// (round T1STORY) THUG1's chapter menu: its script and the global of the chapter it shows (Story.menu)
export const CHAPTER_MENU = { script: "create_chapter_menu", chapter: "current_chapter" };

// The story's tables (chapter_info.qb) by name.
export const STORY_TABLES = [
    "CHAPTER_GOALS",
    "CHAPTER_NUM_GOALS_TO_COMPLETE",
    "CHAPTER_COMPLETION_SCRIPTS",
    "STAGE_TOD_SETTINGS",
    "CHAPTER_LEVELS",
    "LEVEL_CHAPTER_MAP",
    "CHAPTER_TITLES",
    "CHAPTER_DESCRIPTIONS",
    "CHAPTER_STATUS",
    "LEVEL_PEDS_HIDE",
    "total_num_goals",
];

function jsonValue(value: qb.QbValue, names: ReadonlyMap<number, string>): unknown {
    if (value instanceof Name) return qb.nameText(value.value, names);
    if (Array.isArray(value)) return value.map((v) => jsonValue(v, names));
    if (value instanceof qb.Vector) return [...value.values];
    if (value instanceof Struct) {
        const out: Record<string, unknown> = {};
        for (const [k, v] of value.entries) {
            if (k === null) out[String(jsonValue(v, names))] = true;
            else out[qb.nameText(k.value, names)] = jsonValue(v, names);
        }
        return out;
    }
    if (typeof value === "number" || typeof value === "string" || typeof value === "boolean") return value;
    return String(value);
}

// THUG1's story from chapter_info.qb's globals (`globals`: THUG1's names, unrenamed): each chapter with its level (the
// career level's name - `levelOf`: THUG1's load script, by checksum -> it; null for SPONSOR PICK / TEAM PICK /
// EVERYWHERE), its stages with their goals, the goals needed, the time of day and the completion script (its career
// name - `map`).
export function storyOf(
    globals: ReadonlyMap<number, qb.QbValue>,
    names: ReadonlyMap<number, string>,
    levelOf: ReadonlyMap<number, string>,
    map: ReadonlyMap<number, number>,
): Story {
    const get = (n: string): qb.QbValue[] => {
        const v = globals.get(checksum(n));
        return Array.isArray(v) ? v : [];
    };
    const goalsTable = get("CHAPTER_GOALS");
    const needed = get("CHAPTER_NUM_GOALS_TO_COMPLETE");
    const scripts = get("CHAPTER_COMPLETION_SCRIPTS");
    const tods = get("STAGE_TOD_SETTINGS");
    const levels = get("CHAPTER_LEVELS");
    const titles = get("CHAPTER_TITLES");
    const descriptions = get("CHAPTER_DESCRIPTIONS");
    const status = get("CHAPTER_STATUS");
    const text = (v: qb.QbValue | undefined): string => (typeof v === "string" ? v : "");
    const nameOf = (v: qb.QbValue | undefined): string | null =>
        v instanceof Name ? qb.nameText(map.get(v.value) ?? v.value, names) : null;
    const at = (table: qb.QbValue[], c: number, s: number): qb.QbValue | undefined => {
        const row = table[c];
        return Array.isArray(row) ? row[s] : undefined;
    };
    const chapters: StoryChapter[] = goalsTable.map((chapter, c) => {
        const levelInfo = levels[c] instanceof Struct ? (levels[c] as Struct) : new Struct();
        const load = levelInfo.get("checksum");
        const num = levelInfo.get("num");
        const stages = Array.isArray(chapter) ? chapter : [];
        return {
            title: text(titles[c]),
            description: text(descriptions[c]),
            level: load instanceof Name ? (levelOf.get(load.value) ?? null) : null,
            level_title: text(levelInfo.get("text")),
            num: typeof num === "number" ? num : 0,
            open: status[c] === 1,
            stages: stages.map((stage, s): StoryStage => {
                const entries = Array.isArray(stage) ? stage : [];
                const need = at(needed, c, s);
                const completion = at(scripts, c, s);
                return {
                    needed: typeof need === "number" ? need : 0,
                    tod: nameOf(at(tods, c, s)),
                    completion_script: completion instanceof Struct ? nameOf(completion.get("script_name")) : null,
                    goals: entries.flatMap((e): StoryGoal[] => {
                        if (!(e instanceof Struct)) return [];
                        const goal = e.get("goal_id");
                        const extra: Record<string, unknown> = {};
                        let final = false;
                        for (const [k, v] of e.entries) {
                            if (k === null) {
                                if (v instanceof Name && v.value === FINAL) final = true;
                                else extra[String(jsonValue(v, names))] = true;
                            } else if (k.value !== checksum("text") && k.value !== checksum("goal_id")) {
                                extra[qb.nameText(k.value, names)] = jsonValue(v, names);
                            }
                        }
                        return [
                            {
                                text: text(e.get("text")),
                                ...(goal instanceof Name ? { goal: qb.nameText(goal.value, names) } : {}),
                                ...(final ? { final } : {}),
                                ...(Object.keys(extra).length ? { extra } : {}),
                            },
                        ];
                    }),
                };
            }),
        };
    });
    const levelChapter: Record<string, number> = {};
    const chapterMap = globals.get(checksum("LEVEL_CHAPTER_MAP"));
    if (chapterMap instanceof Struct)
        for (const [k, v] of chapterMap.entries) {
            const level = k === null ? undefined : levelOf.get(k.value);
            if (level !== undefined && typeof v === "number") levelChapter[level] = v;
        }
    const total = globals.get(checksum("total_num_goals"));
    return {
        chapters,
        level_chapter: levelChapter,
        total_goals: typeof total === "number" ? total : 0,
        tables: Object.fromEntries(STORY_TABLES.map((t) => [t, PREFIX + t])),
        menu: { script: PREFIX + CHAPTER_MENU.script, chapter: PREFIX + CHAPTER_MENU.chapter },
        source: "scripts/game/menu/chapter_info.qb",
    };
}

// The story's levels in its order: CHAPTER_LEVELS' load scripts (by checksum) at their first chapter - [load, chapter];
// the chapters without a level (`levelOf` hasn't their checksum: SPONSOR PICK, EVERYWHERE...) left out.
export function storyOrder(
    globals: ReadonlyMap<number, qb.QbValue>,
    levelOf: ReadonlyMap<number, string>,
): [number, number][] {
    const levels = globals.get(checksum("CHAPTER_LEVELS"));
    const out: [number, number][] = [];
    (Array.isArray(levels) ? levels : []).forEach((l, chapter) => {
        const load = l instanceof Struct ? l.get("checksum") : undefined;
        if (!(load instanceof Name) || !levelOf.has(load.value) || out.some(([v]) => v === load.value)) return;
        out.push([load.value, chapter]);
    });
    return out;
}

// --- one level's career -------------------------------------------------------------------------------------------

export interface CareerInput {
    port: thug1Port.Thug1Port;
    shared: readonly scriptPort.Source[]; // careerSources(): THUG1's qb.pre files, fresh
    levelFiles: readonly Buffer[]; // the level's own .qb files (node array, _scripts, _sfx)
    array: readonly qb.QbValue[]; // THUG1's node array (includes expanded)
    names: ReadonlyMap<number, string>;
    converted: readonly Struct[]; // the free-skate level's nodes
    levelScripts: ReadonlySet<number>; // the scripts the free-skate level's .qb defines
    // (round T1GOALSCRIPTS) the level's kill scripts its .qb hasn't (no node triggers them, free skate didn't reach
    // them): the career brings those it reaches with their own kill, as free skate does (thug1_port.ts portScripts'
    // ownKills) - New Jersey's NJ_Goal_Gaps_Fail2 (`Skater:KillSkater RestartWalking Node=...`), a goal's fail script, was
    // counted as the level's and defined nowhere
    ownKills?: ReadonlySet<number>;
    // (round REACH-T1SCRIPTS) the kill zones' trigger scripts the free-skate level's .qb writes as its kill pass made them
    // (nodes.killCommands, then PC-THUG1-1's restarts and TP-76's THUGPRO kill zones): script -> [THUG1's own kill
    // command line, the line written]
    zoneKills?: ReadonlyMap<number, readonly [string, string]>;
    // (round T1GOALSCRIPTS) the free-skate level's scripts as its .qb has them (THUG2 bytes): what the career reaches of
    // them is read for the scripts it passes as values (valueScripts)
    levelQbScripts?: ReadonlyMap<number, Buffer>;
    // (round T1NJGOALS) who runs each of the free-skate level's scripts (free skate's translator's contexts): a level
    // script the career translates again (freeSkateCutsDown) keeps its runners
    levelContexts?: ReadonlyMap<number, ReadonlySet<scriptPort.Context>>;
    struct: Struct | undefined; // THUG1's level structure (Levels.qb)
    sectors: ReadonlySet<number>;
    code: string; // THUG1's level code (NJ)
    level: string; // the converted level's name (nj)
    // (round T1STORY) every converted level's load script by THUG1's (Load_NY -> Load_ny, Load_SE -> Load_hh): the story's
    // stage scripts change level by THUG1's names (chapter_info.qb NJ_StageSwitch_GoingToNY's change_level level=load_ny)
    // - and (round STARTNAMES) its level structure by THUG1's (level_NJ -> Level_nj, level_SC -> Level_thug1_sc): the
    // overlay's level list defines them (core Thug2.startUpLevel), so a reference is the list's, never brought
    loads?: ReadonlyMap<number, string>;
    // (round T1CUT) THUG2's own cutscenes' names (thug1_cutscenes.ts thug2Cutscenes): a THUG1 cutscene of such a name
    // is played from cutscenes\thug1\
    thug2Cutscenes?: ReadonlySet<string>;
    // (round T1CUT) the career's scripts THUG1's cutscenes' own scripts call (cutsceneQb callees): brought in every
    // career level, where the cutscenes play
    cutsceneCallees?: ReadonlySet<number>;
    // (round T1CUT2) THUG1's new story's start (thug1_new_story.ts): its cinematics and the script after its
    // Create-a-Skater, brought in every career level (the story's start level - a level without goals, THUG1's CAS room -
    // is one); THUG1's Create-a-Skater entry the career's (CAS_HOOK)
    newStory?: thug1NewStory.NewStory | null;
    // (round T1BRING2) the free-skate level's node pass: the animations its people and animals have, which the career's
    // ped animation commands are checked against with the career's own nodes' (thug1_port.ts AnimCommands)
    freeSkate?: thug1Port.NodePass | null;
}

export interface CareerLevel {
    goalsScript: string;
    nodesName: string;
    goals: string[];
    text: string; // NeverScript: the career nodes and the globals the scripts use
    scripts: Map<number, Buffer>;
    names: Map<number, string>;
    nodeCount: number;
    // what the career leaves out for now: the command or reason -> statements
    leftOut: Map<string, number>;
    // THUG1's story commands the career's scripts call (STORY_COMMANDS): -> call sites
    storyCalls: Map<string, number>;
    renameMap: Map<number, number>;
    // (round T1STORY) THUG1's names the career's scripts reach that resolve to THUG2's definition of the same name
    // (core script_port's shadowed): name -> script / global - the rule is THUG1's own wherever THUG1 defines a name
    thug2Resolved: Map<string, "script" | "global">;
    report: string[];
}

const count = (m: Map<string, number>, k: string, n = 1): void => {
    m.set(k, (m.get(k) ?? 0) + n);
};

// (round T1GOALSCRIPTS) The source scripts the brought scripts pass as argument values that nothing brought yet: a
// goal's callbacks in its AddGoal call (`AddGoal_Collect { ... goal_intro_script=NJ_Goal_Collect5_Intro ... }` - THUG1's
// goal manager runs them by name), a camera's pre_anim_script... - the same kind as the names held in the globals the
// scripts use (careerLevel's roots loop), which were the only ones followed: New Jersey's first story goal, Help Eric,
// had no intro script (the one creating its skate parts), no start and no deactivate script, and the story could not
// get past it (425 such names over the levels). Read from the translated scripts (statements left out name nothing):
// every name token that isn't a parameter reference (`<name>`) nor an animation key's value (Translator.animationKeys:
// THPS3's `Anim=StandIdle` names a clip that is a script's name too) and that is a source script the translator can
// bring. A statement's own command is no value: a script called is already reached. The free-skate level's scripts the
// career reaches (`level`: the written .qb's, which the career uses as they are - provided) are read the same way:
// San Diego's AddGoal of SD_Goal_Gaps13 is in one of them, and its start / deactivate / success scripts were brought by
// neither.
// The components a script run on an object it names by a parameter may use: what any of the level's objects (their
// contexts) has, CObject's always.
export function anyObjectComponents(contexts: Iterable<scriptPort.Context>): Set<string> {
    const out = new Set(scriptPort.SAFE_COMPONENTS[scriptPort.ANY_OBJECT]);
    for (const c of contexts) for (const w of scriptPort.SAFE_COMPONENTS[c] ?? []) out.add(w);
    return out;
}

export interface ValueScriptsOf {
    readonly contexts: ReadonlyMap<number, unknown>; // the scripts already brought
    readonly where: ReadonlyMap<number, unknown>; // the sources' scripts
    canBring(name: number): boolean;
    animationKeys(): ReadonlySet<number>;
}

export function valueScripts(
    out: ReadonlyMap<number, Buffer>,
    translator: ValueScriptsOf,
    level: ReadonlyMap<number, Buffer> = new Map(),
): Set<number> {
    const animKeys = translator.animationKeys();
    const found = new Set<number>();
    const read = new Set<number>(); // (the level's scripts read)
    const todo = [...out.values()];
    for (let code = todo.pop(); code !== undefined; code = todo.pop()) {
        const toks = [...qb.tokens(code, true)];
        toks.forEach(([, t, p], k) => {
            if (t !== 0x16) return;
            const name = p.readUInt32LE(0);
            const body = level.get(name);
            if (body !== undefined && !out.has(name) && !read.has(name)) {
                read.add(name);
                todo.push(body);
            }
            if (translator.contexts.has(name) || found.has(name)) return;
            const before = toks[k - 1];
            if (before !== undefined && before[1] === 0x2d) return;
            const key = toks[k - 2];
            if (before !== undefined && before[1] === 0x07 && key !== undefined && key[1] === 0x16) {
                if (animKeys.has(key[2].readUInt32LE(0))) return;
            }
            if (translator.where.has(name) && translator.canBring(name)) found.add(name);
        });
    }
    return found;
}

// (round T1NJGOALS) Whether free skate's translation of a level script (thug1_port.ts: script_port's LEFT_OUT, THUG1's
// LEFT_OUT and LEFT_OUT_PREFIXES, less KEPT_IN) leaves out a statement the career's keeps (the same less CAREER_LEFT_OUT /
// CAREER_LEFT_OUT_PREFIXES, CAREER_KEPT_IN, the story commands STORY_EDITS gives the framework). Read on THUG1's own
// names: a name token that is no argument's key, value or parameter reference - a statement's command, or a
// condition's.
const FREE_LEFT_OUT = new Set([...scriptPort.LEFT_OUT, ...thug1Port.LEFT_OUT.map((n) => n.toLowerCase())]);
const FREE_PREFIXES = thug1Port.LEFT_OUT_PREFIXES.map((p) => p.toLowerCase());
// (round TWIN6: free skate keeps THUG1's story reads - thug1_port.ts STORY_READS)
const FREE_KEPT = new Set(thug1Port.KEPT_IN.map((n) => n.toLowerCase()));
const FREE_STORY_READS: ReadonlySet<number> = new Set(thug1Port.STORY_READS.keys());
const CAREER_OUT = new Set([...scriptPort.LEFT_OUT, ...[...CAREER_LEFT_OUT.keys()].map((n) => n.toLowerCase())]);
const CAREER_PREFIXES = CAREER_LEFT_OUT_PREFIXES.map((p) => p.toLowerCase());
const CAREER_KEPT = new Set([...CAREER_KEPT_IN, ...STORY_COMMANDS].map((n) => n.toLowerCase()));
export function freeSkateLeavesOut(text: string): boolean {
    const t = text.toLowerCase();
    return !FREE_KEPT.has(t) && (FREE_LEFT_OUT.has(t) || FREE_PREFIXES.some((p) => t.startsWith(p)));
}
export function careerKeeps(name: number, text: string): boolean {
    if (STORY_EDITS.has(name)) return true;
    const t = text.toLowerCase();
    return CAREER_KEPT.has(t) || !(CAREER_OUT.has(t) || CAREER_PREFIXES.some((p) => t.startsWith(p)));
}
export function freeSkateCutsDown(body: readonly scriptPort.Tok[], names: ReadonlyMap<number, string>): boolean {
    return body.some((tok, k) => {
        const name = tok.name();
        if (name === null) return false;
        const before = body[k - 1];
        const after = body[k + 1];
        if (before !== undefined && (before.t === 0x07 || before.t === 0x2d)) return false;
        if (after !== undefined && after.t === 0x07) return false;
        const text = names.get(name);
        return text !== undefined && !FREE_STORY_READS.has(name) && freeSkateLeavesOut(text) && careerKeeps(name, text);
    });
}

// (round REACH-T1SCRIPTS) Whether a script is one statement calling a kill command itself (`SK3_KillSkater nodename=X`,
// `Skater:KillSkater Node=X`): all a kill zone's command carries. THUG1's kill commands (core nodes.ts KILL_COMMANDS).
const KILL_COMMAND_NAMES: ReadonlySet<number> = new Set(
    ["SK3_KillSkater", "SK3_KillSkater_Water", "SK3_KillSkater_Pungee", "SK3_Killskater_Finish", "KillSkater"].map(
        checksum,
    ),
);
const SKATER_NAME = checksum("Skater");
export function onlyItsKill(body: readonly scriptPort.Tok[], _names: ReadonlyMap<number, string>): boolean {
    const lines: scriptPort.Tok[][] = [[]];
    for (const tok of body) {
        if (scriptPort.EOL.includes(tok.t)) lines.push([]);
        else lines.at(-1)!.push(tok);
    }
    const statements = lines.filter((l) => l.length);
    if (statements.length !== 1) return false;
    const [first, second, third] = statements[0]!;
    const head = first?.name() === SKATER_NAME && second?.t === 0x42 ? third : first;
    const name = head?.name();
    return name !== null && name !== undefined && KILL_COMMAND_NAMES.has(name);
}

// (round T1NJWALK) Whether free skate's translation of a level script rewrites one of its statements for THUG2's ped AI:
// a Ped_InitAI with a walking-animation key (thug1_port.ts WALK_KEYS - `WalkAnims=default_drunk_anim_assets`), which
// free skate passes as THUG2's Anim_Types (ownPedRewrites, thug1_peds.ts animTypes). The career runs THUG1's own ped
// scripts (its Ped_InitAI is sk4_PedScripts.qb's, which reads WalkAnims=, not Anim_Types), so it translates such a
// script again, as written. The statement is found on THUG1's tokens: the command, then the key before an `=`.
const PED_INIT_AI = checksum("Ped_InitAI");
export function freeSkateRewritesPeds(body: readonly scriptPort.Tok[]): boolean {
    let inPedInit = false;
    return body.some((tok, k) => {
        if (scriptPort.EOL.includes(tok.t)) inPedInit = false;
        const name = tok.name();
        if (name === null) return false;
        if (name === PED_INIT_AI) inPedInit = true;
        return inPedInit && thug1Port.WALK_KEYS.has(name) && body[k + 1]?.t === 0x07;
    });
}

const loadValue = (struct: Struct | undefined): number | null => {
    const v = struct?.get("load_script");
    return v instanceof Name ? v.value : null;
};

export function careerLevel(input: CareerInput): CareerLevel | null {
    const { port, array, struct, level } = input;
    // (round T1CUT2: a level without goals - the new story's start level, THUG1's CAS room - has a career too: the
    // new story's scripts, no goals)
    const goalsValue = struct?.get("goals_script");
    if (!(goalsValue instanceof Name) && !(input.newStory && loadValue(struct) === input.newStory.start)) return null;
    const goalsThug1 = goalsValue instanceof Name ? goalsValue.value : 0;
    const names = new Map(input.names);
    const goalsScript = `${level}_career_goals`;
    const nodesName = `${level}_career_nodes`;
    const report: string[] = [];
    const levelSources = input.levelFiles.map((d) => new scriptPort.Source(d, thug1Port.LEVEL, true));
    const sources = [...input.shared, ...levelSources];
    if (input.newStory) sources.push(thug1NewStory.cinematicSource(input.newStory, names));
    for (const s of sources) for (const [k, v] of s.names) if (!names.has(k)) names.set(k, v);
    // (the goals, from the sources as THUG1 names them)
    const templates = new Map<number, [string, boolean]>();
    for (const s of input.shared) {
        if (!CAREER_FILE.test(s.label)) continue;
        for (const [name, body] of s.scripts) {
            const type = goalTypeOf(body);
            if (type !== null) templates.set(name, type);
        }
    }
    const levelBodies = new Map<number, readonly scriptPort.Tok[]>();
    for (const s of levelSources) for (const [k, v] of s.scripts) levelBodies.set(k, v);
    const goals = goalsThug1 ? goalIds(goalsThug1, levelBodies, templates, level) : [];
    const map = renames(sources, names, goalsThug1, goalsThug1 ? goalsScript : "");
    // (round T1CUT2) THUG1's Create-a-Skater entry: the career's (thug1_new_story.ts CAS_HOOK)
    if (input.newStory) {
        const [from, to] = thug1NewStory.CAS_HOOK;
        names.set(checksum(to), to);
        map.set(checksum(from), checksum(to));
    }
    for (const [thug1, load] of input.loads ?? []) {
        const value = checksum(load);
        names.set(value, load);
        if (value !== thug1) map.set(thug1, value);
    }
    // (round T1NJGOALS: the level's scripts free skate cut down, read before the story edits rename their commands)
    const cutDown = new Set<number>();
    for (const s of levelSources)
        for (const [k, body] of s.scripts)
            if (freeSkateCutsDown(body, names) || freeSkateRewritesPeds(body)) cutDown.add(map.get(k) ?? k);
    let edited = 0;
    let cutscenes = 0;
    for (const s of sources) {
        renamedSource(s, map);
        edited += storyEdits(s, names);
        cutscenes += cutsceneEdits(s, input.thug2Cutscenes ?? new Set());
    }
    report.push(
        `THUG1's story layer under ${PREFIX}: ${map.size - 1} names; framework commands: ${edited} statements; cutscene paths: ${cutscenes}`,
    );

    // The career nodes: THUG1's nodes the free-skate level hasn't (by name), of CAREER_CLASSES, made as the free-skate
    // port makes its objects (thug1_port.ts NodePass) - GenericNodes as THUG1 has them.
    const levelNames = new Set<number>();
    for (const n of input.converted) {
        const v = n.get("Name");
        if (v instanceof Name) levelNames.add(v.value);
    }
    const allNames = new Set<number>();
    const candidates: [number, Struct][] = []; // [index in THUG1's array, node]
    const notBrought = new Map<string, number>();
    array.forEach((n, i) => {
        if (!(n instanceof Struct)) return;
        const v = n.get("Name");
        if (!(v instanceof Name)) return;
        allNames.add(v.value);
        if (levelNames.has(v.value)) return;
        const cls = nodes.classOf(n, names);
        if (!CAREER_CLASSES.has(cls)) {
            count(notBrought, `class ${cls || "?"}`);
            return;
        }
        candidates.push([i, n]);
    });
    const pass = new thug1Port.NodePass(
        port,
        candidates.map(([, n]) => n),
        names,
        input.sectors,
        new Set(),
        input.code,
    );
    const made: [number, Struct][] = []; // [index in THUG1's array, career node]
    pass.kept.forEach((n, k) => {
        if (n instanceof Struct && n.get("Name") instanceof Name) made.push([candidates[k]![0], n]);
    });
    for (const [what, n] of pass.counts) if (what.startsWith("left out")) notBrought.set(what, n);
    const careerNames = new Set(made.map(([, n]) => (n.get("Name") as Name).value));

    // The scripts: the goals script and what it reaches, the career nodes' trigger scripts, and the scripts the globals
    // they use name (a goal's parameters' callbacks, the stage scripts), to a fixed point.
    const objects = new Map<number, scriptPort.Context>();
    for (const n of [...input.converted, ...made.map(([, m]) => m)]) {
        const v = n.get("Name");
        const context = thug1Port.objectContext(n, names);
        if (v instanceof Name && context) objects.set(v.value, context);
    }
    // A script a value names (a global's, an argument's: whoever the value is handed to runs it - a collect goal's
    // goal_collect_object_init_script, run by `RunScriptOnObject ID=<ID>` on each of its objects; a callback) runs on an
    // object not known here, or on none: one of the level's objects, with what any of them has - a command stays when
    // one kind of runner can run it (the game logs one its object hasn't and answers false). Taken as run by no object,
    // set_goal_collect_exception lost its Obj_SetInnerRadius: an inner radius of 0 never sees the skater, and Help
    // Eric's skate parts could not be picked up.
    const anyObject = anyObjectComponents(objects.values());
    const translatable = (label: string): boolean =>
        label === thug1Port.LEVEL ||
        careerBrings(label) ||
        // (round T1CUT2: the new story's start - its cinematics and THUG1's flow files they reach)
        (input.newStory != null && (label === thug1NewStory.LABEL || thug1NewStory.FLOW_FILES.includes(label)));
    const provided = new Set([
        ...input.levelScripts,
        // (the scripts the overlay's start-up files define - round STARTNAMES, core Thug2.startScripts: the level list's
        // load scripts, Levels.qb; THUG1's driving scripts, installed as the game's own start files - PC-THUG1-22, round
        // T1VEHSETUP: the career calls them, never brings a second copy - a level file defining a start file's name
        // takes it away on unload)
        ...port.thug2.startScripts,
        ...PROVIDED,
        ...["LoadTerrain", "LoadAllParticleTextures", "load_level_anims"].map(checksum),
        ...(input.newStory ? [checksum(thug1NewStory.CAS_HOOK[1])] : []),
    ]);
    const roots: [number, scriptPort.Context][] = goalsThug1 ? [[checksum(goalsScript), scriptPort.NONE]] : [];
    for (const [, n] of made) {
        const script = n.get("TriggerScript");
        if (script instanceof Name) roots.push([script.value, thug1Port.runsBy(n, names)]);
    }
    for (const c of input.cutsceneCallees ?? []) roots.push([c, scriptPort.ANY_OBJECT]);
    if (input.newStory) {
        for (const c of input.newStory.cinematics) roots.push([checksum(c.script), scriptPort.SKATER]);
        if (input.newStory.afterCas !== null) roots.push([input.newStory.afterCas, scriptPort.NONE]);
        // (round T1BEDROOM: what THUG1's create options menu spawns - set_cas_cam - spawned by the career's menu)
        for (const s of input.newStory.casSpawns) roots.push([s, scriptPort.NONE]);
        // (round T1PAUSE: the Done outside the sequence - exit_cas)
        if (input.newStory.casExit !== null) roots.push([input.newStory.casExit, scriptPort.NONE]);
    }
    // (round T1PAUSE) The level structure's entry scripts (startup_script / setup_script) that call the career's own
    // scripts - its story files' (CAREER_FILE), the new story's flow files' or THUG1's Create-a-Skater entry (CAS_HOOK) -
    // are the career's too: the free-skate level's translation left those calls out (scripts free skate doesn't
    // bring), so the career translates the script again into its .qb, which replaces the level's while the career runs.
    // THUG1's CAS room's cas_bedroom_Startup opens the create options (launch_pre_cas_menu) whenever the room is loaded
    // outside the new story's sequence - the pause menu's Edit Appearance (pause_launch_level level=load_cas) - and
    // hides the goal points; its free-skate copy kept neither and the room loaded as a level to skate.
    const careerOwned = (label: string): boolean =>
        CAREER_FILE.test(label) ||
        (input.newStory != null && (label === thug1NewStory.LABEL || thug1NewStory.FLOW_FILES.includes(label)));
    const careerScripts = new Set<number>(input.newStory ? [checksum(thug1NewStory.CAS_HOOK[1])] : []);
    for (const s of sources) if (careerOwned(s.label)) for (const k of s.scripts.keys()) careerScripts.add(k);
    for (const key of ["startup_script", "setup_script"]) {
        const entry = struct?.get(key);
        if (!(entry instanceof Name) || roots.some(([r]) => r === entry.value)) continue;
        const body = levelSources.find((s) => s.scripts.has(entry.value))?.scripts.get(entry.value);
        if (body === undefined || !body.some((t) => t.t === 0x16 && careerScripts.has(t.name()!))) continue;
        provided.delete(entry.value);
        roots.push([entry.value, scriptPort.NONE]);
    }
    // (round T1NJGOALS) The level's scripts whose free-skate translation left out a statement the career keeps - THUG1's
    // goal manager and story commands, its panels... (freeSkateCutsDown) - are translated again by the career, as the
    // entry scripts above: the level's .qb has them cut down, and the career used that copy as it was. New Jersey's
    // NJ_VallelyChecker (run by NJ_startup's NJ_PostStartupSpawnScript) lost `GoalManager_GetCurrentChapterAndStage`,
    // so `(<currentchapter> = 0) and (<currentstage> = 0)` was false at the story's start and it created Mike V
    // (TRG_G_Special_Pro, whose goal isn't offered until a later stage) instead of killing him - a goal giver nobody
    // could talk to. Run by whoever runs it in free skate (levelContexts - New Jersey's trick spot triggers, run by the
    // skater crossing a trigger, keep their StartGap / EndGap); one free skate never reached by any of the level's
    // objects, or none (ANY_OBJECT).
    let regained = 0;
    for (const k of cutDown) {
        if (!provided.has(k) || roots.some(([r]) => r === k)) continue;
        provided.delete(k);
        const runners = input.levelContexts?.get(k);
        for (const c of runners?.size ? runners : new Set<scriptPort.Context>([scriptPort.ANY_OBJECT]))
            roots.push([k, c]);
        regained++;
    }
    report.push(
        `career: ${regained} of the level's scripts translated again (free skate left out statements the career keeps, or rewrote its people's Ped_InitAI for THUG2's ped AI)`,
    );
    // (round REACH-T1SCRIPTS; port decisions D-3 / D-144: the careers' kill zones are the source's own) The kill zones'
    // trigger scripts the free-skate level writes as one kill command - its kill pass keeps the kill, its sound and death
    // messages and drops the rest; TP-76 puts THUGPRO's kill zone there - are THUG1's own in the career where they differ:
    // translated again from THUG1's script, its kills kept (ownKills). New Jersey's TRGP_TetrisRespawnerScript runs
    // TetrisRespawn (wait, a goal panel, `Skater:KillSkater Node=TRG_G_Tetris_RestartNode`); free skate wrote TP-76's empty
    // kill zone and TetrisRespawn was brought nowhere. One whose kill names no restart stays the kill pass's: THUG2 leaves
    // a skater killed without one dead (PC-THUG1-1 names it).
    const zoneScripts = new Set<number>();
    let zonesKeptForRestart = 0;
    for (const [k, [own, written]] of input.zoneKills ?? []) {
        const key = map.get(k) ?? k;
        const body = levelBodies.get(k);
        if (body === undefined || roots.some(([r]) => r === key)) continue;
        if (onlyItsKill(body, names) && own === written) continue;
        if (!/\b(?:node|nodename)=/i.test(own)) {
            zonesKeptForRestart++;
            continue;
        }
        provided.delete(key);
        zoneScripts.add(key);
        const runners = input.levelContexts?.get(k);
        for (const c of runners?.size ? runners : new Set<scriptPort.Context>([scriptPort.SKATER]))
            roots.push([key, c]);
    }
    if (zoneScripts.size || zonesKeptForRestart)
        report.push(
            `career: ${zoneScripts.size} kill zones' trigger scripts THUG1's own (free skate's kill pass or TP-76 differ); ${zonesKeptForRestart} kept as the kill pass's (THUG1's kill names no restart)`,
        );
    const rootSet = new Set(roots.map(([r]) => r));
    const nodeNames = new Set([...levelNames, ...careerNames]);
    // (round T1BRING2: THUG1ALL's rule for ped animation commands - kept where every object running the script has the
    // animations it names - for the career's scripts too: the runners are the level's nodes and the career's)
    const free = input.freeSkate ?? null;
    const animCommands: thug1Port.AnimCommands | null =
        free === null
            ? null
            : {
                  runners: thug1Port.scriptRunners(
                      sources,
                      [...input.converted, ...made.map(([, m]) => m)],
                      names,
                      new Map(),
                      struct,
                  ),
                  // (a person plays what the level loaded for its people - the animations free skate's scripts name,
                  // free.ownMore; an animal's whole set is loaded)
                  anims: new Map(
                      [...free.nodeAnims, ...pass.nodeAnims].map(([node, set]) => [
                          node,
                          free.animalNodes.has(node) || pass.animalNodes.has(node)
                              ? set
                              : new Set([...set].filter((a) => free.ownMore.has(a))),
                      ]),
                  ),
                  isAnim: (a) =>
                      port.thug2.anims.has(a) ||
                      (port.peds?.isAnim(a) ?? false) ||
                      free.isAnimalAnim(a) ||
                      pass.isAnimalAnim(a),
              };
    let tr: thug1Port.Thug1Translator | null = null;
    let out = new Map<number, Buffer>();
    for (let round = 0; round < 20; round++) {
        const translator = new thug1Port.Thug1Translator(
            sources,
            port.thug2,
            translatable,
            nodeNames,
            allNames,
            names,
            {
                provided,
                objects,
                components: { [scriptPort.ANY_OBJECT]: anyObject },
                ownKills: [...(input.ownKills ?? []), ...zoneScripts],
                leftOut: [...CAREER_LEFT_OUT.keys()],
                leftOutPrefixes: CAREER_LEFT_OUT_PREFIXES,
                keptIn: CAREER_KEPT_IN,
                strictConditions: true,
                proximInside: true,
                sounds: port.sounds,
                auditPart: "career",
                animCommands,
                // (round OWNPARTICLES, D-153: THUG1's own particle textures - thug1_particle_textures.ts)
                renames: port.particleRenames,
            },
        );
        tr = translator;
        out = translator.run(roots);
        let grew = false;
        const visit = (value: qb.QbValue): void => {
            if (value instanceof Name) {
                if (
                    !rootSet.has(value.value) &&
                    !provided.has(value.value) &&
                    translator.where.has(value.value) &&
                    translator.canBring(value.value)
                ) {
                    rootSet.add(value.value);
                    roots.push([value.value, scriptPort.ANY_OBJECT]);
                    grew = true;
                }
            } else if (Array.isArray(value)) value.forEach(visit);
            else if (value instanceof Struct) for (const [, v] of value.entries) visit(v);
        };
        for (const g of translator.usedGlobals) {
            const value = translator.globals.get(g);
            if (value !== undefined) visit(value);
        }
        for (const s of valueScripts(out, translator, input.levelQbScripts)) {
            if (rootSet.has(s)) continue;
            rootSet.add(s);
            roots.push([s, scriptPort.ANY_OBJECT]);
            grew = true;
        }
        if (!grew) break;
    }
    const translator = tr!;

    // The career nodes written: Links as names, a trigger script nothing brought taken off.
    const linksKey = checksum("Links");
    const triggerKey = checksum("TriggerScript");
    const available = (script: number): boolean =>
        out.has(script) || port.thug2.scripts.has(script) || provided.has(script);
    const careerNodes: Struct[] = [];
    let scriptsOff = 0;
    for (const [, node] of made) {
        const entries: qb.Entry[] = [];
        for (const [k, v] of node.entries) {
            if (k !== null && k.value === linksKey && Array.isArray(v)) {
                const linked = v.flatMap((i) => {
                    const target = typeof i === "number" ? input.array[i] : undefined;
                    const n = target instanceof Struct ? target.get("Name") : undefined;
                    return n instanceof Name && (levelNames.has(n.value) || careerNames.has(n.value)) ? [n] : [];
                });
                if (linked.length) entries.push([k, linked]);
                continue;
            }
            if (k !== null && k.value === triggerKey && v instanceof Name && !available(v.value)) {
                scriptsOff++;
                continue;
            }
            entries.push([k, v]);
        }
        careerNodes.push(new Struct(entries));
    }
    let text = translator.globalsNs();
    text += `${nodesName} = [\n${careerNodes.map((n) => `    ${qb.toNs(n, names, 1)}`).join("\n")}\n]\n`;

    // What the career leaves out for now, and THUG1's story commands it calls.
    const leftOut = new Map(translator.leftOut);
    const storyCalls = new Map<string, number>();
    const storyNames = new Map(STORY_COMMANDS.map((c) => [checksum(c), c]));
    for (const code of out.values()) {
        for (const [, t, p] of qb.tokens(code, true)) {
            if (t !== 0x16) continue;
            const c = storyNames.get(p.readUInt32LE(0));
            if (c !== undefined) count(storyCalls, c);
        }
    }
    const thug2Resolved = new Map(
        [...translator.shadowed].map(([n, kind]) => [names.get(n) ?? `0x${n.toString(16)}`, kind] as const),
    );
    let bytes = 0;
    for (const code of out.values()) bytes += code.length;
    const worst = [...leftOut].sort((a, b) => b[1] - a[1]);
    report.push(
        `career: ${goals.length} goals, ${out.size} scripts (${bytes} bytes), ${careerNodes.length} nodes of ${candidates.length} candidates` +
            ` (${scriptsOff} trigger scripts taken off); left out ${worst.reduce((a, [, n]) => a + n, 0)} statements: ${worst
                .slice(0, 20)
                .map(([k, v]) => `${k} x${v}`)
                .join(", ")}`,
    );
    if (notBrought.size)
        report.push(
            `THUG1 nodes the career doesn't bring: ${[...notBrought]
                .sort()
                .map(([k, v]) => `${k} ${v}`)
                .join(", ")}`,
        );
    if (storyCalls.size)
        report.push(
            `THUG1's goal manager commands under THUG2's names (the career's state): ${[...storyCalls]
                .sort()
                .map(([k, v]) => `${k} x${v}`)
                .join(", ")}`,
        );
    if (thug2Resolved.size) {
        const of = (kind: string): string[] => [...thug2Resolved].filter(([, k]) => k === kind).map(([n]) => n);
        report.push(
            `THUG1's names reached that resolve to THUG2's of the name: ${of("script").length} scripts, ` +
                `${of("global").length} globals (careers JSON thug2_resolved)`,
        );
    }
    return {
        goalsScript,
        nodesName,
        goals,
        text,
        scripts: out,
        names,
        nodeCount: careerNodes.length,
        leftOut,
        storyCalls,
        renameMap: map,
        thug2Resolved,
        report,
    };
}

// (round T1STORY) THUG1's names the career reaches that resolve to THUG2's (CareerLevel.thug2Resolved), over every
// level: each name with its kind and the levels that reach it - the list a check of the rule (THUG1's own wherever
// THUG1 defines a name; THUG2's only for the career's host list) reads
export function thug2Resolved(levels: readonly ConvertedCareerLevel[]): {
    count: number;
    names: { name: string; kind: string; levels: string[] }[];
} {
    const by = new Map<string, { kind: string; levels: string[] }>();
    for (const l of levels)
        for (const [name, kind] of l.result.thug2Resolved ?? []) {
            const have = by.get(name) ?? { kind, levels: [] };
            have.levels.push(l.name);
            by.set(name, have);
        }
    const names = [...by]
        .sort(([a], [b]) => (a.toLowerCase() < b.toLowerCase() ? -1 : a.toLowerCase() > b.toLowerCase() ? 1 : 0))
        .map(([name, v]) => ({ name, kind: v.kind, levels: v.levels }));
    return { count: names.length, names };
}

// --- careers/thug1.json -------------------------------------------------------------------------------------------

export interface ConvertedCareerLevel {
    code: string; // THUG1's (NJ)
    name: string; // the converted level's (nj)
    thug1Load: number; // THUG1's load script (Load_NJ), as CHAPTER_LEVELS names it
    load: string; // the converted level's load script (Load_nj)
    title: string; // THUG1's name for it (the chapter list's)
    result: CareerLevel;
    // (round T1BEDROOM) THUG1's level structure has frontend_level=1 (the CAS room: its create options and Create-a-
    // Skater run there, the room's skater posed for them): the career's entry says so (frontend_level=1) - the career's
    // front end there, not THUG2's free-skate level structure (its free skate is a level played)
    frontEnd?: boolean;
}

export interface LeftOut {
    what: string;
    reason: string;
    source: string;
}

// --- the difficulty --------------------------------------------------------------------------------------------

// (round T1STORY) THUG1's new story asked for its difficulty first (skateshop.qb create_career_difficulty_menu, each
// row `make_main_menu_item {text=.. pad_choose_params={new_menu_script=set_career_difficulty dif=<n>}}` and its focus
// description; set_career_difficulty: dif -1 - TOO EASY - sets its flags - DIFFICULTY_MODE_TOO_EASY, and in the career
// the story's own - and plays at level 0, every other row unsets them; then GoalManager_SetDifficultyLevel).
export const DIFFICULTY_FILE = "skateshop.qb";
export interface DifficultyRow {
    text: string;
    dif: number;
    description: string;
}
export interface Difficulty {
    rows: DifficultyRow[];
    too_easy_flags: string[];
    source: string;
}
const DIF = checksum("dif");
const TEXT = checksum("text");
const DESCRIPTION = checksum("description");
const SET_GLOBAL_FLAG = checksum("SetGlobalFlag");
const FLAG = checksum("flag");
const CAREER_MODE = checksum("career");

function textOf(tok: scriptPort.Tok | undefined): string | null {
    if (tok === undefined || (tok.t !== STRING && tok.t !== 0x1c)) return null;
    const end = tok.p.indexOf(0);
    return tok.p.subarray(0, end < 0 ? tok.p.length : end).toString("latin1");
}

export function difficultyOf(source: scriptPort.Source): Difficulty | null {
    const menu = source.scripts.get(checksum("create_career_difficulty_menu"));
    const set = source.scripts.get(checksum("set_career_difficulty"));
    if (menu === undefined || set === undefined) return null;
    const rows: DifficultyRow[] = [];
    let text: string | null = null;
    menu.forEach((t, k) => {
        const name = t.name();
        if (name === null || menu[k + 1]?.t !== 0x07) return;
        const value = menu[k + 2];
        if (name === TEXT) text = textOf(value) ?? text;
        else if (name === DIF && value?.t === 0x17 && text !== null) {
            rows.push({ text, dif: value.p.readInt32LE(0), description: "" });
            text = null;
        } else if (name === DESCRIPTION && rows.length && rows[rows.length - 1]!.description === "")
            rows[rows.length - 1]!.description = textOf(value) ?? "";
    });
    // (the flags of set_career_difficulty's first branch - dif = -1 -: outside its switch, or in its `case career`)
    const flags: string[] = [];
    let ifs = 0;
    let inSwitch = false;
    let caseName: number | null = null;
    for (let k = 0; k < set.length; k++) {
        const t = set[k]!;
        if (t.t === 0x25) ifs++;
        else if (t.t === 0x26 && ifs === 1) break;
        else if (t.t === 0x28) ifs--;
        else if (t.t === 0x3c) inSwitch = true;
        else if (t.t === 0x3d) inSwitch = false;
        else if (t.t === 0x3e) caseName = set[k + 1]?.name() ?? null;
        else if (t.t === 0x3f) caseName = null;
        else if (t.name() === SET_GLOBAL_FLAG && set[k + 1]?.name() === FLAG && set[k + 2]?.t === 0x07) {
            const flag = set[k + 3]?.name();
            if (flag != null && (!inSwitch || caseName === CAREER_MODE)) {
                const flagName = source.names.get(flag);
                if (flagName !== undefined) flags.push(flagName);
            }
        }
    }
    if (!rows.length) return null;
    return {
        rows,
        too_easy_flags: flags,
        source: `scripts/game/menu/${DIFFICULTY_FILE} create_career_difficulty_menu`,
    };
}

// The careers JSON (the decomp's career framework + the story flow of round THUG1CAREER's record): the story levels in
// their order, each open as the story reaches it (unlock `story`), the story itself.
export function careerJson(
    order: readonly [number, number][],
    levels: readonly ConvertedCareerLevel[],
    story: Story,
    leftOut: LeftOut[] = [],
    flagLevels: readonly SelectLevel[] = [], // (the level select's levels the story doesn't name: opened by their flag)
    difficulty: Difficulty | null = null, // (round T1STORY: the new story's difficulty menu)
    newStory: thug1NewStory.NewStory | null = null, // (round T1CUT2: the new story's start)
    names: ReadonlyMap<number, string> = new Map(),
): Record<string, unknown> {
    const byLoad = new Map(levels.map((l) => [l.thug1Load, l]));
    const careerLevels: Record<string, unknown>[] = [];
    for (const [load, chapter] of order) {
        const l = byLoad.get(load);
        if (l === undefined) {
            leftOut.push({
                what: `the story's level of chapter ${chapter + 1} (${story.chapters[chapter]?.level_title ?? "?"})`,
                reason: "not converted (no THUG1 level of that load script in this convert)",
                source: "scripts/game/menu/chapter_info.qb CHAPTER_LEVELS",
            });
            continue;
        }
        careerLevels.push({
            level: l.name,
            load_script: l.load,
            title: l.title,
            goals_script: l.result.goalsScript,
            goals: l.result.goals,
            // (opened by the story as it reaches the level's first chapter; open at the start when that chapter is -
            // CHAPTER_STATUS)
            unlock: { kind: "story", chapter, open: story.chapters[chapter]?.open ?? false },
            source: "scripts/game/menu/chapter_info.qb CHAPTER_LEVELS",
            career_qb: `levels\\${l.name}\\${l.name}_career.qb`,
            career_nodes: l.result.nodesName,
            // (round T1BEDROOM: THUG1's front end - its level structure's frontend_level, the CAS room)
            ...(l.frontEnd ? { frontend_level: 1 } : {}),
        });
    }
    for (const f of flagLevels) {
        const l = byLoad.get(f.load);
        if (l === undefined) continue;
        careerLevels.push({
            level: l.name,
            load_script: l.load,
            title: l.title,
            goals_script: l.result.goalsScript,
            goals: l.result.goals,
            // (closed until THUG1's scripts set its flag - the career's flag of the name)
            unlock: { kind: "story", flag: f.flag, open: false },
            source: "scripts/game/menu/gamemenu.qb level_select_menu_level_info",
            career_qb: `levels\\${l.name}\\${l.name}_career.qb`,
            career_nodes: l.result.nodesName,
            // (round T1BEDROOM: THUG1's front end - its level structure's frontend_level, the CAS room)
            ...(l.frontEnd ? { frontend_level: 1 } : {}),
        });
    }
    // (round T1CUT2) the new story's start: its level (THUG1's CAS room - a career level of no goals, not in the
    // career's level list: THUG1's level select never had it), its cinematics by the levels converted, the script after
    // its Create-a-Skater
    let start: Record<string, unknown> | null = null;
    const startLevel = newStory === null ? undefined : byLoad.get(newStory.start);
    if (newStory !== null && startLevel === undefined)
        leftOut.push({
            what: "the new story's start (THUG1's CAS room)",
            reason: "not converted (no THUG1 level of that load script in this convert): a new story starts in its first level",
            source: `scripts/game/${thug1NewStory.START_FILE} set_career_difficulty`,
        });
    if (newStory !== null && startLevel !== undefined) {
        const cinematics = newStory.cinematics.flatMap((c) => {
            const l = byLoad.get(c.load);
            return l === undefined ? [] : [{ load_script: l.load, script: c.script }];
        });
        start = {
            start: startLevel.load,
            global: names.get(newStory.global) ?? `0x${newStory.global.toString(16)}`,
            cinematics,
            ...(newStory.afterCas === null ? {} : { after_cas: names.get(newStory.afterCas) ?? "" }),
            // (round T1PAUSE: the Done outside the sequence)
            ...(newStory.casExit === null ? {} : { cas_exit: names.get(newStory.casExit) ?? "" }),
            ...(newStory.casSpawns.length === 0
                ? {}
                : { cas_spawns: newStory.casSpawns.map((s) => names.get(s) ?? `0x${s.toString(16)}`) }),
            levels: [
                {
                    level: startLevel.name,
                    load_script: startLevel.load,
                    title: startLevel.title,
                    goals_script: startLevel.result.goalsScript,
                    goals: startLevel.result.goals,
                    unlock: { kind: "none", reason: "the new story's start level" },
                    source: `scripts/game/${thug1NewStory.START_FILE} set_career_difficulty`,
                    career_qb: `levels\\${startLevel.name}\\${startLevel.name}_career.qb`,
                    career_nodes: startLevel.result.nodesName,
                    // (round T1BEDROOM: THUG1's front end - its level structure's frontend_level, the CAS room)
                    ...(startLevel.frontEnd ? { frontend_level: 1 } : {}),
                },
            ],
            source: "scripts/game/gameflow.qb, skateshop.qb, edit_skater.qb; levels/cas_bedroom/cas_bedroom_scripts.qb",
        };
    }
    // (what the career's scripts leave out for now, summed over the levels, with the round that brings it)
    const statements = new Map<string, number>();
    for (const l of levels) for (const [k, v] of l.result.leftOut) count(statements, k, v);
    for (const [k, v] of [...statements].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)))
        leftOut.push({
            what: `${k} (${v} statements)`,
            reason:
                LEFT_OUT_LOWER.get(k.replace(/^left out: /, "").toLowerCase()) ??
                "left out by the translation (core script_port) - round T1GOALS audits it",
            source: "the career's translated scripts",
        });
    return {
        format: 1,
        id: CAREER_ID,
        title: "THUG1 STORY",
        game: "THUG1",
        // (THUG2 gives one goal point per won goal itself - career-framework CAREER4c; THUG1's goal_success counts them
        // against total_num_goals, goal_utilities.qb)
        points: { kind: "goal_points", per_goal: 1 },
        flow: "story",
        script_prefix: PREFIX,
        story: start === null ? story : { ...story, new_story: start },
        ...(difficulty === null ? {} : { difficulty }),
        levels: careerLevels,
        left_out: leftOut,
        thug2_resolved: thug2Resolved(levels),
    };
}

// --- cutscenes (round T1CUT) --------------------------------------------------------------------------------------

export const CUTSCENE_LABEL = "cutscene_qb"; // (a THUG1 cutscene's own script file - thug1_cutscenes.ts TYPE.qb)

export interface CutsceneQb {
    scripts: Map<number, Buffer>; // the cutscene's own scripts, translated
    globalsText: string; // its globals (the people it creates, CutsceneObjectNames), NeverScript
    names: Map<number, string>;
    callees: Set<number>; // the career's scripts its scripts call (roots of each career level: thug1_levels.ts)
    leftOut: Map<string, number>;
    // (round T1CUT2) its people as the levels' (NodePass counts: "people: peds as THUG1's own people"...); their
    // animation sets are the level's that plays the cutscene, as in THUG1 (its levels' load_level_anims load them)
    people: Map<string, number>;
}

// A THUG1 cutscene's script file (its CutKey_<name>_<frame> event scripts, its people's trigger scripts, the
// structures CreateFromStructure makes them from) for THUG2: translated as the career's scripts are - THUG1's story
// files' names under PREFIX (cutscene.qb's CutsceneFadeIn -> thug1_CutsceneFadeIn), the framework's commands - but only
// the file's own scripts are written into it: the career's scripts they call are the career levels' (callees, roots of
// each level's career translation), so loading and unloading the cutscene's file (the decomp's cutscene_package.cpp,
// "%08x.qb") never defines or removes one of them. The objects its statements address: the people it creates (as
// peds), the skater.
export function cutsceneQb(
    data: Buffer,
    port: thug1Port.Thug1Port,
    shared: readonly scriptPort.Source[], // careerSources(): fresh
    names0: ReadonlyMap<number, string>,
    loads: ReadonlyMap<number, string>,
): CutsceneQb {
    const names = new Map(names0);
    const own = new scriptPort.Source(data, CUTSCENE_LABEL, true);
    const sources = [...shared, own];
    for (const s of sources) for (const [k, v] of s.names) if (!names.has(k)) names.set(k, v);
    const map = renames(sources, names, 0, "");
    for (const [thug1, load] of loads) {
        const value = checksum(load);
        names.set(value, load);
        if (value !== thug1) map.set(thug1, value);
    }
    for (const s of sources) {
        renamedSource(s, map);
        storyEdits(s, names);
    }
    // (round T1CUT2) its people - the CS_ structures CreateFromStructure makes them from are THUG1's ped nodes - as the
    // levels' people are (thug1_port.ts NodePass: THUG1's own profile, models, skeleton and animation sets, or THUG2's
    // where THUG1's can't be brought), in place of THUG1's names for them
    const people = [...own.globals].filter(
        (e): e is [number, Struct] => e[1] instanceof Struct && nodes.classOf(e[1], names) === "pedestrian",
    );
    const peopleLeftOut = new Map<string, number>();
    const pass = people.length
        ? new thug1Port.NodePass(
              port,
              people.map(([, v]) => v),
              names,
              new Set(),
          )
        : null;
    if (pass !== null) {
        people.forEach(([k], i) => {
            own.globals.set(k, pass.kept[i]!);
        });
        for (const [k, v] of pass.counts) peopleLeftOut.set(`people: ${k}`, v);
    }
    const created = [...own.globals.keys()];
    const objects = new Map<number, scriptPort.Context>();
    for (const [k, v] of own.globals) {
        if (!(v instanceof Struct)) continue;
        const context = thug1Port.objectContext(v, names);
        if (context) objects.set(k, context);
    }
    // (the career's scripts: provided - the levels bring them)
    const provided = new Set<number>([...PROVIDED, ...port.thug2.startScripts]);
    for (const s of shared) if (CAREER_FILE.test(s.label)) for (const k of s.scripts.keys()) provided.add(k);
    const translator = new thug1Port.Thug1Translator(
        sources,
        port.thug2,
        (label) => label === CUTSCENE_LABEL,
        created,
        created,
        names,
        {
            provided,
            objects,
            leftOut: [...CAREER_LEFT_OUT.keys()],
            keptIn: CAREER_KEPT_IN,
            strictConditions: true,
            sounds: port.sounds,
            auditPart: "career",
            renames: port.particleRenames,
        },
    );
    const roots: [number, scriptPort.Context][] = [...own.scripts.keys()].map((k) => [k, scriptPort.NONE]);
    for (const v of own.globals.values()) {
        const trigger = v instanceof Struct ? v.get("TriggerScript") : undefined;
        if (trigger instanceof Name && v instanceof Struct)
            roots.push([trigger.value, thug1Port.objectContext(v, names) ?? scriptPort.NONE]);
    }
    const out = translator.run(roots);
    const scripts = new Map<number, Buffer>();
    const ownNames = new Set(own.scripts.keys());
    const callees = new Set<number>();
    for (const [k, v] of out) if (ownNames.has(k)) scripts.set(k, v);
    for (const code of scripts.values())
        for (const [, t, p] of qb.tokens(code, true))
            if (t === 0x16 && provided.has(p.readUInt32LE(0))) callees.add(p.readUInt32LE(0));
    // (its globals: those its scripts use, and every structure it makes people from)
    for (const k of own.globals.keys()) translator.usedGlobals.add(k);
    return {
        scripts,
        globalsText: translator.globalsNs(),
        names,
        callees,
        leftOut: new Map(translator.leftOut),
        people: peopleLeftOut,
    };
}
