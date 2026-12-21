// NOT ORIGINAL - (round T1CUT2) THUG1's new story's start, read from THUG1's own scripts for the career (thug1_career.ts).
//
// THUG1 began a new story with a cinematic sequence (the user, 2026-12-19: "we press our difficulty and go to a
// cinematic"), not a skater select:
//   skateshop.qb set_career_difficulty        career_options_menu_exit {new_menu_script=story_options_change_level
//                                             level=load_cas}: the start level (`start`)
//   skateshop.qb story_options_change_level   with level=load_cas: change in_cinematic_sequence=1 (`global`), the custom
//                                             skater, change_level
//   gameflow.qb (StandardGameFlowBody)       each `if LevelIs <load> { if (in_cinematic_sequence = 1) { ... return } }`
//                                             - what a level of the sequence plays once loaded (`cinematics`): in the
//                                             CAS room play_first_cutscene (edit_skater.qb: Intro_01.cut, exitScript
//                                             launch_pre_cas_menu - its Create-a-Skater); in New Jersey
//                                             in_cinematic_sequence=0, VIEWED_CUTSCENE_NJ_01V, NJ_01V.cut, exitScript
//                                             ChapterTitle_and_Restore_Start_Key
//   CAS_BEDROOM_scripts.qb create_pre_cas_menu  its Done with in_cinematic_sequence = 1: pre_cas_menu_exit
//                                             new_menu_script=show_intro_2 (`afterCas`) - Intro_02.cut, exitScript
//                                             end_intro_2: exit_cas level=load_nj.
// Each cinematic becomes a career script of its own (thug1_new_story_<load>: the branch with its test, the `return`
// that ended StandardGameFlow dropped - the career runs it once the level is loaded: the content pipeline's
// ported_career_new_story_level), translated with the career's scripts (roots of every career level); the scripts they
// reach (edit_skater.qb's, gameflow.qb's - FLOW_FILES) come along as the career's other scripts do. THUG1's
// Create-a-Skater entry (launch_pre_cas_menu) is the career's (CAS_HOOK: the content pipeline's ported_career_story_cas,
// whose Done goes on with `afterCas`, and which spawns what THUG1's create options menu - CAS_BEDROOM_scripts.qb
// create_pre_cas_menu - spawned: `casSpawns`, set_cas_cam, the room's camera and the skater posed for the menu).
// (round T1BEDROOM) Without them set_cas_cam (CAS_intro_cam, the skater's physics paused, SkateShopAI, the skater at
// cas_player_restart off his board) never ran - the skater skated about the room under the menu, the camera wherever
// Intro_01 left it. launch_pre_cas_menu stays the hook: THUG1's own would bring its Create-a-Deck branch
// (create_deck_design_menu, THUG1's whole edit_skater menus), whose names are THUG2's start files' too.

import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

export const LABEL = "thug1_new_story"; // (the cinematics' scripts' source)
export const FLOW_FILES = ["edit_skater.qb", "gameflow.qb"];
export const START_FILE = "skateshop.qb";
// THUG1's Create-a-Skater entry -> the career's (the content pipeline's ported_career_story_cas - round T1CAS's hook;
// round T1CAS2 brings THUG1's create_pre_cas_menu)
export const CAS_HOOK: readonly [string, string] = ["launch_pre_cas_menu", "ported_career_story_cas"];

const IF = 0x25;
const ELSE = 0x26;
const ENDIF = 0x28;
const RETURN = 0x29;
const EQUALS = 0x07;
const OPEN = 0x0e;
const INTEGER = 0x17;

export interface Cinematic {
    load: number; // THUG1's load script of the level
    script: string; // our script's name
    body: scriptPort.Tok[];
}

export interface NewStory {
    start: number; // THUG1's load script of the level the story starts in (load_cas)
    global: number; // the sequence's global (in_cinematic_sequence)
    cinematics: Cinematic[];
    afterCas: number | null; // the script the Create-a-Skater's Done goes on with (show_intro_2)
    casSpawns: number[]; // (round T1BEDROOM) the scripts THUG1's create options menu spawns (set_cas_cam)
    // (round T1PAUSE) the Done's script outside the sequence (exit_cas: back to the level the pause menu's Edit
    // Appearance left - return_to_level -, the menu opened by the CAS room's startup script), or null
    casExit: number | null;
}

// Each `if` of a body: its index, the index after its condition's line, its else's and endif's indices.
interface IfBlock {
    at: number;
    body: number;
    elseAt: number | null;
    end: number;
}
function ifBlocks(body: readonly scriptPort.Tok[]): IfBlock[] {
    const out: IfBlock[] = [];
    const open: IfBlock[] = [];
    body.forEach((t, k) => {
        if (t.t === IF) {
            let line = k + 1;
            while (line < body.length && !scriptPort.EOL.includes(body[line]!.t)) line++;
            const b: IfBlock = { at: k, body: line + 1, elseAt: null, end: -1 };
            open.push(b);
            out.push(b);
        } else if (t.t === ELSE && open.length) open[open.length - 1]!.elseAt = k;
        else if (t.t === ENDIF && open.length) open.pop()!.end = k;
    });
    return out.filter((b) => b.end >= 0);
}

// The value of `<key>=<name>` in tokens [from, to), or null.
function nameArg(body: readonly scriptPort.Tok[], key: number, from: number, to: number): number | null {
    for (let k = from; k + 2 < to; k++)
        if (body[k]!.name() === key && body[k + 1]!.t === EQUALS && body[k + 2]!.name() !== null)
            return body[k + 2]!.name();
    return null;
}

// Whether an if's condition is `(<global> = 1)`: the global.
function sequenceTest(body: readonly scriptPort.Tok[], b: IfBlock): number | null {
    const c = body.slice(b.at + 1, b.body);
    const k = c.findIndex((t) => t.t === OPEN);
    if (k < 0) return null;
    const g = c[k + 1]?.name();
    return g != null && c[k + 2]?.t === EQUALS && c[k + 3]?.t === INTEGER && c[k + 3]!.p.readInt32LE(0) === 1
        ? g
        : null;
}

export function newStoryOf(
    shared: readonly scriptPort.Source[],
    casScripts: scriptPort.Source | null, // (the CAS level's script file)
    names: ReadonlyMap<number, string>,
): NewStory | null {
    const byLabel = (l: string): scriptPort.Source | undefined => shared.find((s) => s.label === l);
    const set = byLabel(START_FILE)?.scripts.get(checksum("set_career_difficulty"));
    const flows = byLabel("gameflow.qb")?.scripts;
    if (set === undefined || flows === undefined) return null;
    // (the start: the level story_options_change_level is handed)
    const change = checksum("story_options_change_level");
    const k = set.findIndex((t) => t.name() === change);
    if (k < 0) return null;
    let end = k;
    while (end < set.length && !scriptPort.EOL.includes(set[end]!.t)) end++;
    const start = nameArg(set, checksum("level"), k, end);
    if (start === null) return null;
    // (the cinematics: an `if LevelIs <load>` holding an `if (<global> = 1)`)
    const levelIs = checksum("LevelIs");
    const cinematics: Cinematic[] = [];
    let global: number | null = null;
    for (const flow of flows.values()) {
        const blocks = ifBlocks(flow);
        for (const outer of blocks) {
            if (flow[outer.at + 1]?.name() !== levelIs) continue;
            const load = flow[outer.at + 2]?.name();
            if (load == null) continue;
            const inner = blocks.find(
                (b) => b.at >= outer.body && b.end <= (outer.elseAt ?? outer.end) && sequenceTest(flow, b) !== null,
            );
            if (inner === undefined) continue;
            const g = sequenceTest(flow, inner)!;
            if (global !== null && g !== global) continue;
            global = g;
            const kept = flow.slice(inner.at, inner.end + 1).filter((t) => t.t !== RETURN);
            const loadText = names.get(load) ?? `0x${load.toString(16)}`;
            cinematics.push({
                load,
                script: `thug1_new_story_${loadText}`,
                body: [
                    new scriptPort.Tok(0x01, Buffer.alloc(0), inner.at - 1),
                    ...kept,
                    new scriptPort.Tok(0x01, Buffer.alloc(0), inner.end + 1),
                ],
            });
        }
    }
    if (global === null) return null;
    // (after the Create-a-Skater: its Done's new_menu_script in a branch of the sequence)
    let afterCas: number | null = null;
    let casExit: number | null = null;
    const casSpawns: number[] = [];
    const pre = casScripts?.scripts.get(checksum("create_pre_cas_menu"));
    if (pre !== undefined)
        for (const b of ifBlocks(pre)) {
            if (sequenceTest(pre, b) !== global) continue;
            const s = nameArg(pre, checksum("new_menu_script"), b.body, b.elseAt ?? b.end);
            if (s !== null) {
                afterCas = s;
                // (round T1PAUSE: the same Done outside the sequence - the else branch's item's script)
                if (b.elseAt !== null) casExit = nameArg(pre, checksum("pad_choose_script"), b.elseAt, b.end);
                break;
            }
        }
    // (round T1BEDROOM: what the menu spawns - `spawnscript <name>` - spawned by the career's menu each time it opens)
    if (pre !== undefined) {
        const spawn = checksum("spawnscript");
        pre.forEach((t, k) => {
            const s = t.name() === spawn ? pre[k + 1]?.name() : null;
            if (s != null && !casSpawns.includes(s)) casSpawns.push(s);
        });
    }
    return { start, global, cinematics, afterCas, casSpawns, casExit };
}

// The cinematics as a source of their own (translated with the career's scripts).
export function cinematicSource(story: NewStory, names: Map<number, string>): scriptPort.Source {
    const source = new scriptPort.Source(Buffer.from([0]), LABEL, true);
    for (const c of story.cinematics) {
        const name = checksum(c.script);
        names.set(name, c.script);
        source.names.set(name, c.script);
        source.scripts.set(name, c.body);
    }
    return source;
}
