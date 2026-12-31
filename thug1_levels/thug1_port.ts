// NOT ORIGINAL - a THUG1 level's node array kept nearly whole in THUG2, with its scripts (thug2-level-converter-core/level_port/
// script_port.ts translates them): THUG1's nodes, scripts and objects are THUG2's own predecessors (the same classes,
// keys, ped AI - Ped_InitAI -, car paths, bouncy objects, proximity nodes, sound emitters), so the level's peds,
// vehicles, moving objects, particles and scripts come along as they are, checked against what THUG2 has:
//
//   nodes      restarts, rails, level geometry and KOTH crowns as before (thug2-level-converter-core/level_port/nodes.ts); waypoints,
//              climbing nodes (ledges, ladders), proximity nodes, sound emitters whole; LevelObjects as LevelObjects
//              (their sectors are in their own space - static geometry put them at the level's origin), bouncy ones
//              with their rigid body settings; peds as THUG1's own people - its models, skeletons and animations
//              (thug1_peds.ts) - or, where THUG1's model can't be brought, with THUG2's skeleton and animations
//              (THPS6_human) and a THUG2 profile (THUG1's own name when THUG2 has it); vehicles and game objects whose
//              model THUG2 has
//              (Data\models); particle objects of THUG1's own textures (thug1_particle_textures.ts: thug1_<name>) or
//              whose texture THUG2 has (Data\images\particles). Lights, goal nodes
//              (GenericNodes other than crowns) and objects of models THUG2 lacks are left out (placeholders: the
//              Links are indices).
//   scripts    from the node trigger scripts (the sectors', rails' and proximity nodes' run by the skater, the
//              objects' by them) and the level structure's startup_script / setup_script, through everything they
//              call, from the level's own .qb files and THUG1's level designers' shared files. THUG1's goals (the
//              goal manager), cutscenes, panels and the skater's state are left out (script_port's list and LEFT_OUT
//              here).
//
// Nothing of either game is stored: everything is read from the user's installs each time.

import * as fs from "node:fs";
import * as path from "node:path";
import * as menuScreens from "thug2-level-converter-core/level_port/menu_screens.ts";
import * as nodes from "thug2-level-converter-core/level_port/nodes.ts";
import * as pathSpawns from "thug2-level-converter-core/level_port/path_spawns.ts";
import * as pedRigs from "thug2-level-converter-core/level_port/ped_rigs.ts";
import * as pedsCars from "thug2-level-converter-core/level_port/peds_cars.ts";
import * as prx from "thug2-level-converter-core/level_port/prx.ts";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { bodyRefs } from "thug2-level-converter-core/level_port/reach.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { decodeLatin1, hex8 } from "thug2-level-converter-core/lib/text.ts";
import { type Animal, Thug1Animals, Thug1Skeletons } from "./thug1_animals.ts";
import { modelKey, Thug1Models } from "./thug1_models.ts";
import * as thug1Particles from "./thug1_particle_textures.ts";
import { Thug1Peds } from "./thug1_peds.ts";
import { THUG1_PLATFORM } from "./thug1_platform.ts";

export const LEVEL = "level";

// THUG1's scripts by name, a later source's over an earlier's (as the translator reads them).
export const scriptBodies = (sources: readonly scriptPort.Source[]): Map<number, scriptPort.Tok[]> =>
    new Map(sources.flatMap((s) => [...s.scripts]));

// (round PORTGAP 6, D-197; round MENURULE) THUG1's own menus a level opens by itself - its board shop, its
// Create-a-Skater: those of THUG1's front-end rooms (their structures' frontend_level). They are its career's; free
// skate's room is a place to skate. The other levels open none: what their scripts reach there redraws a menu that is
// open already (a goal's team member brings the pro's theme: set_current_theme's swap_themes_menu), so nothing of
// theirs is left out for it - San Diego's goal Gaps13 lost its start and its end.
export const isFrontEndRoom = (struct: Struct | undefined): boolean => struct?.get("frontend_level") === 1;
export const roomMenus = (
    struct: Struct | undefined,
    sources: readonly scriptPort.Source[],
): ReadonlyMap<number, string> => (isFrontEndRoom(struct) ? menuScreens.sourceMenus(scriptBodies(sources)) : new Map());

// THUG1 commands left out besides script_port's (goals, chapters, cutscenes, saves, career-only things).
export const LEFT_OUT = [
    "initialize_secret_tapes",
    "initialize_oldskool_icons",
    "goal_want_to_save",
    "Create_Panel_Message",
    "Create_Panel_Block",
    "Create_Panel_Sprite",
    "PlaySkaterCamAnim",
    "ClearExceptionGroup",
    "SetSkaterCamAnimShouldPause",
    "PlayCutscene",
    "PlayMovie_ChapterMovie",
    "UnlockLevel",
    "SetFlag",
    "UnsetFlag",
    "StartGoal",
    "SpawnSkaterScript",
    // (THUG1's level / career flags are its own numbers - FLAG_NY_JPIN_INSIDE_BOT isn't THUG2's: GetFlag of
    // it read far outside the flag bits, 0x005844C0 - Manhattan crashed loading)
    "GetFlag",
    "GetGlobalFlag",
    "IsFlagSet",
];
// (<LV>_AddGoal_<name>: the single-player goals' registrations - THUGPRO's <LV>_Goals have none of them either, only
// the multiplayer game modes' goals; goals_script's statements. Evidence: round TPMATCH-THUG1, 11 levels)
export const GOAL_CODES = ["nj", "ny", "fl", "sd", "hi", "vc", "sj", "ru", "se", "sc", "dj", "ph", "vn", "hn", "sc2"];
export const LEFT_OUT_PREFIXES = [
    "GoalManager_",
    "Goal_",
    "Chapter_",
    "CS_",
    "Cutscene",
    ...GOAL_CODES.map((code) => `${code}_AddGoal`),
];
// script_port's left-out commands THUG1's level scripts may use: THUG2 has their sounds (LoadSound is checked against
// Data\sounds); GoalManager_HasWonGoal, THUG2's own command (false for a goal the goal manager hasn't or that isn't
// won: the drivable cars' `if (GoalManager_HasWonGoal name=NY_Goal_Race) || ...` stay as THUG1 and THUGPRO have them,
// not `GotParam thps3_port_never` - round TPGOALS; PC-THUG1-22's goals counted as won still say true).
// (Obj_PlayAnim & co: kept only by the AnimCommands rule below - an animation the level doesn't load crashed Hawaii
// loading; the rule keeps a command only where its runners' animations are loaded.)
// (round DROPROWS) GoalManager_GoalIsActive and GoalManager_GoalExists likewise: THUG2's own tests of a named goal,
// false for a goal the goal manager hasn't (0x005594F0 / goal_manager_cfuncs3.cpp) - as THUG1's free skate, which
// loads no story goals, answered them. Left out, `if NOT GoalManager_GoalIsActive name=...` was decided false: Florida's
// drawbridge arms (FL_BridgeUP / FL_BridgeDown) never moved and its horse gaps (FL_Gap_Blue1 / 2) never counted, San
// Diego's gap scripts never stopped the skater. (GoalManager_GoalFlagSet stays left out: THUG2's reads a missing goal
// through null - 0x005597C0 - and THUG1's scripts ask it only from their goals' own scripts.)
export const KEPT_IN = ["LoadSound", "GoalManager_HasWonGoal", "GoalManager_GoalIsActive", "GoalManager_GoalExists"];

// The ported career these levels belong to (the decomp's careers/<id>.json, thug1_career.ts).
export const CAREER_ID = "thug1";
// (round TWIN6, port decision D-51: the user, 2026-12-24) THUG1's story reads a level makes outside the career: THUG1's
// free skate read its goal manager's chapter and stage, loaded with the profile - New Jersey's drivable car, Mike V,
// the flies, Proset1, Russia's world state. Kept as the career framework's command with the career named, which answers
// from that career's save (a completed story without one) outside its career mode - the decomp's
// ported_career_story.h. The career's own scripts get the same command without career= (thug1_career.ts STORY_EDITS).
export const STORY_READS: ReadonlyMap<number, string> = new Map([
    [checksum("GoalManager_GetCurrentChapterAndStage"), "PortedCareer_GetChapterAndStage"],
]);

// Skeletons / animations THUG2's peds use (THUG1's THPS5_human ones aren't loaded by THUG2).
export const HUMAN = ["THPS6_human", "animload_THPS6_human"] as const;

function nameOf(names: Map<number, string>, text: string): Name {
    const value = checksum(text);
    if (!names.has(value)) names.set(value, text);
    return new Name(value);
}

function textOf(value: qb.QbValue | undefined, names: ReadonlyMap<number, string>): string {
    return value instanceof Name ? (names.get(value.value) ?? "") : "";
}

export function placeholder(names: Map<number, string>): Struct {
    return new Struct([[nameOf(names, "Class"), nameOf(names, "LeftOut")]]);
}

// THUG2 gap scripts whose gap script parameter must be given (Thug1Translator.command): script -> [key, default].
export const GAP_SCRIPT_DEFAULTS: ReadonlyMap<number, readonly [string, string]> = new Map([
    [checksum("GetGap"), ["GapScript", "EmptyScript"] as const],
    [checksum("Gap_CarHop"), ["gapscript", "CarHopGapScript"] as const],
]);

// (round THUG1ALL) The ped animation commands of THUG1's scripts (script_port's LEFT_OUT spells them): kept where the
// objects running the script have the animations they name (AnimCommands).
export const ANIM_COMMANDS: ReadonlySet<number> = new Set(
    ["Obj_PlayAnim", "Obj_CycleAnim", "Obj_WaitAnimFinished", "Obj_SetAnimCycleMode"].map(checksum),
);
// (a runner that isn't an object with animations of its own: the skater, a script run by no node)
export const NOT_ANIMATED = 0;

export interface AnimCommands {
    // script -> the nodes running it (their names), NOT_ANIMATED among them when anything else runs it (scriptRunners)
    runners: ReadonlyMap<number, ReadonlySet<number>>;
    // node name -> the animations its object has (NodePass.nodeAnims); a node not in it has none of its own
    anims: ReadonlyMap<number, ReadonlySet<number>>;
    // whether a name is an animation of either game (a statement's other names - cycle, its flags - aren't)
    isAnim: (name: number) => boolean;
}

export interface Thug1TranslatorOptions extends scriptPort.TranslatorOptions {
    sounds?: Iterable<string>;
    // goals counted as won (PC-THUG1-22 - drivable_cars.ts, by checksum): `GoalManager_HasWonGoal name=<goal>` of one is
    // true - the goal manager is left out (no THUG1 goals here), which otherwise makes it false
    wonGoals?: Iterable<number>;
    animCommands?: AnimCommands | null;
}

export class Thug1Translator extends scriptPort.Translator {
    // script_port's translator (LoadSound of a sound THUG2 doesn't have is kept since round TPPASS2: THUG2 loads nothing and logs).
    readonly sounds: ReadonlySet<string>;

    // THUG2's own scripts for its own objects of these classes (Thug2.scriptNeeds follows every branch of them -
    // the skater-ped and car-skitching paths - so it would refuse THUG2's ped AI on a ped): by name prefix / name.
    static readonly TRUSTED: Readonly<Partial<Record<scriptPort.Context, readonly string[]>>> = {
        [scriptPort.PED]: ["ped_"],
        [scriptPort.VEHICLE]: ["car_"],
    };

    constructor(
        sources: readonly scriptPort.Source[],
        thug2: scriptPort.Thug2,
        translatable: (label: string) => boolean,
        nodeNames: Iterable<number>,
        allNodeNames: Iterable<number>,
        names: Map<number, string>,
        options: Thug1TranslatorOptions = {},
    ) {
        const { sounds, wonGoals, animCommands, ...rest } = options;
        // (round PLATFORMTESTS, D-157: THUG1 PC's answers to its platform tests - thug1_platform.ts)
        super(sources, thug2, translatable, nodeNames, allNodeNames, names, { platform: THUG1_PLATFORM, ...rest });
        this.animCommands = animCommands ?? null;
        this.sounds = new Set(sounds ?? []);
        this.wonGoals = new Set(wonGoals ?? []);
    }

    readonly wonGoals: ReadonlySet<number>;
    readonly animCommands: AnimCommands | null;
    static readonly HAS_WON_GOAL = checksum("GoalManager_HasWonGoal");

    override condition(
        toks: readonly scriptPort.Tok[],
        contexts: ReadonlySet<scriptPort.Context>,
        discover: boolean,
    ): scriptPort.Tok[] {
        // (PC-THUG1-22: `GoalManager_HasWonGoal name=<a goal counted as won>` -> `NOT GotParam <never>`, always true - the
        // whole condition; each such test inside an expression - New Jersey's `(... Race6) or (<currentchapter> > 0)` -
        // `1 = 1`)
        const content = toks.filter((t) => !scriptPort.EOL.includes(t.t));
        const wonAt = (k: number): boolean => {
            const [command, key, equals, goal] = content.slice(k, k + 4);
            return (
                command?.t === 0x16 &&
                command.name() === Thug1Translator.HAS_WON_GOAL &&
                key?.t === 0x16 &&
                key.name() === checksum("name") &&
                equals?.t === 0x07 &&
                goal?.t === 0x16 &&
                this.wonGoals.has(goal.name()!)
            );
        };
        if (content.length === 4 && wonAt(0)) {
            this.note("goal counted as won (PC-THUG1-22)");
            return [new scriptPort.Tok(0x39, Buffer.alloc(0), content[0]!.i), ...this.never(content[0]!.i)];
        }
        if (content.length > 4 && content.some((_, k) => wonAt(k))) {
            const out: scriptPort.Tok[] = [];
            for (let k = 0; k < content.length; k++) {
                if (wonAt(k)) {
                    // (inside an expression no `not`: neither the game's expression reader nor the TS translation
                    // takes one there - `1 = 1`, an integer comparison, is true)
                    this.note("goal counted as won (PC-THUG1-22)");
                    const one = (): scriptPort.Tok =>
                        new scriptPort.Tok(0x17, Buffer.from([1, 0, 0, 0]), content[k]!.i);
                    out.push(one(), new scriptPort.Tok(0x07, Buffer.alloc(0), content[k]!.i), one());
                    k += 3;
                } else out.push(content[k]!);
            }
            return super.condition(out, contexts, discover);
        }
        return super.condition(toks, contexts, discover);
    }

    // (round THUG1ALL) Why a ped animation command (ANIM_COMMANDS) is left out, or null to keep it as it is: kept where
    // every object running the script (or the `object:` it is on) is a THUG1 object with animations of its own - an
    // animal, one of THUG1's own people - and every animation it names (a name of either game's animations after an
    // anim key: anim=Walk, anim=random{...}) is one some runner has (which runner plays it is the script's own choice,
    // as in THUG1). Its animations are then loaded: an animal's whole set, a person's by name (scriptAnims). An
    // animation passed in (<anim>) can't be checked: left out.
    animWhy(toks: readonly scriptPort.Tok[]): string | null {
        const anim = this.animCommands!;
        const script = this.translating;
        const runners =
            this.onTarget !== null ? new Set([this.onTarget]) : script === null ? undefined : anim.runners.get(script);
        if (runners === undefined || runners.size === 0) return "run by objects not known";
        if (runners.has(NOT_ANIMATED)) return "run by something without animations of its own";
        const sets: ReadonlySet<number>[] = [];
        for (const r of runners) {
            const set = anim.anims.get(r);
            if (set === undefined) return `${this.text(r)} has no animations of its own`;
            sets.push(set);
        }
        for (let k = 1; k < toks.length; k++) {
            const t = toks[k]!;
            if (t.t !== 0x16 || toks[k + 1]?.t !== 0x07 || !this.text(t.name()!).toLowerCase().includes("anim"))
                continue;
            // (the value: a name, a local, or a random choice of names - up to the next key)
            for (let j = k + 2; j < toks.length; j++) {
                const v = toks[j]!;
                if (v.t === 0x16 && toks[j + 1]?.t === 0x07) break;
                if (v.t === 0x2d && j === k + 2) return "an animation passed in";
                if (v.t !== 0x16 || !anim.isAnim(v.name()!)) continue;
                if (!sets.some((set) => set.has(v.name()!)))
                    return `${[...runners].map((r) => this.text(r)).join(", ")} hasn't ${this.text(v.name()!)}`;
            }
        }
        return null;
    }

    // (round TWIN7, D-50) A `key=<list>` animation parameter naming one of THUG1's own lists (Ped_InitAI
    // standing_anims=Skater2_goal_wait - pro_anims.qb's) is kept where every object running the statement is one of
    // THUG1's own with every animation the list names, through the globals it names (Tombstone_goal_spectate =
    // Tombstone_goal_wait): THUG1's ped_standing_idle then draws from THUG1's list, as THUG1 did. The animations are
    // loaded with the people's others (scriptAnims reaches them through the list). Else dropped (core: the default).
    override animListKept(_key: number, list: number): boolean {
        const anim = this.animCommands;
        const script = this.translating;
        if (anim === null) return false;
        const runners =
            this.onTarget !== null ? new Set([this.onTarget]) : script === null ? undefined : anim.runners.get(script);
        if (runners === undefined || runners.size === 0 || runners.has(NOT_ANIMATED)) return false;
        const named = listAnims(list, this.globals, anim.isAnim);
        if (!named.size) return false;
        for (const r of runners) {
            const set = anim.anims.get(r);
            if (set === undefined || [...named].some((a) => !set.has(a))) return false;
        }
        return true;
    }

    override thug2ScriptOk(name: number, contexts: Iterable<scriptPort.Context>): boolean {
        const list = [...contexts];
        const text = this.text(name).toLowerCase();
        if (list.every((c) => (Thug1Translator.TRUSTED[c] ?? []).some((prefix) => text.startsWith(prefix))))
            return true;
        return super.thug2ScriptOk(name, list);
    }

    override command(
        toksIn: scriptPort.Tok[],
        contexts: ReadonlySet<scriptPort.Context>,
        discover: boolean,
    ): scriptPort.Tok[] | null {
        let toks = toksIn;
        const first = toks[0];
        const story =
            first !== undefined && first.t === 0x16 && toks.length === 1 ? STORY_READS.get(first.name()!) : undefined;
        if (first !== undefined && story !== undefined) {
            this.note(`${this.text(first.name()!)}: the career's story (${story} career=${CAREER_ID})`);
            const command = checksum(story);
            const career = checksum(CAREER_ID);
            const careerKey = checksum("career");
            if (!this.names.has(command)) this.names.set(command, story);
            if (!this.names.has(careerKey)) this.names.set(careerKey, "career");
            if (!this.names.has(career)) this.names.set(career, CAREER_ID);
            return [
                scriptPort.nameTok(command, first.i),
                scriptPort.nameTok(careerKey, first.i),
                new scriptPort.Tok(0x07, Buffer.alloc(0), first.i),
                scriptPort.nameTok(career, first.i),
            ];
        }
        if (first !== undefined && first.t === 0x16 && ANIM_COMMANDS.has(first.name()!) && this.animCommands !== null) {
            const why = this.animWhy(toks);
            if (why === null) return toks;
            this.note(`${this.text(first.name()!)}: ${why}`);
            return null;
        }
        const gap = first !== undefined && first.t === 0x16 ? GAP_SCRIPT_DEFAULTS.get(first.name()!) : undefined;
        if (first !== undefined && gap !== undefined) {
            // (THUG2's GetGap / Gap_CarHop end their gap with GapScript=<GapScript>: called without one, the loader's
            // scan of the trigger scripts for gaps (ForEachScriptCall 0x0045C950) follows a gap script that isn't
            // there and reads through a null - Manhattan's cars crashed it loading. Given explicitly: the default.)
            const [k, value] = gap;
            if (!toks.slice(1).some((t) => t.t === 0x16 && t.name() === checksum(k))) {
                if (!this.names.has(checksum(k))) this.names.set(checksum(k), k);
                if (!this.names.has(checksum(value))) this.names.set(checksum(value), value);
                toks = [
                    ...toks,
                    scriptPort.nameTok(checksum(k), first.i),
                    new scriptPort.Tok(0x07, Buffer.alloc(0), first.i),
                    scriptPort.nameTok(checksum(value), first.i),
                ];
            }
        }
        return super.command(toks, contexts, discover);
    }
}

// (round TWIN7) The animations a list global names, through the globals it names in turn (a global's value read once).
export function listAnims(
    list: number,
    globals: ReadonlyMap<number, qb.QbValue>,
    isAnim: (name: number) => boolean,
): Set<number> {
    const out = new Set<number>();
    const seen = new Set<number>();
    const walk = (v: qb.QbValue): void => {
        if (v instanceof Name) {
            if (isAnim(v.value)) out.add(v.value);
            else if (!seen.has(v.value) && globals.has(v.value)) {
                seen.add(v.value);
                walk(globals.get(v.value)!);
            }
        } else if (Array.isArray(v)) v.forEach(walk);
        else if (v instanceof Struct) for (const [, x] of v.entries) walk(x);
    };
    walk(new Name(list));
    return out;
}

// os.walk's files under root as paths relative to it (the walk's order: each folder's files, then its folders).
function walkFiles(root: string): string[] {
    const out: string[] = [];
    if (!fs.existsSync(root)) return out;
    const visit = (dir: string, rel: string): void => {
        const entries = fs.readdirSync(dir, { withFileTypes: true });
        for (const e of entries) if (!e.isDirectory()) out.push(rel ? `${rel}\\${e.name}` : e.name);
        for (const e of entries) if (e.isDirectory()) visit(path.join(dir, e.name), rel ? `${rel}\\${e.name}` : e.name);
    };
    visit(root, "");
    return out;
}

// os.path.splitext(p)[0]
function withoutExtension(p: string): string {
    const slash = Math.max(p.lastIndexOf("\\"), p.lastIndexOf("/"));
    const dot = p.lastIndexOf(".");
    if (dot <= slash) return p;
    if (/^\.+$/.test(p.slice(slash + 1, dot + 1))) return p;
    return p.slice(0, dot);
}

export class Thug1Port {
    // What bringing THUG1 levels' scripts and objects along needs, read once: THUG2's commands, ped profiles, models,
    // particle textures and sounds; THUG1's shared script files (qb.pre).
    readonly thug2: scriptPort.Thug2;
    readonly root: string;
    private readonly modelRefs = new Map<string, Map<number, string>>();
    readonly assets: pedsCars.Thug2Assets;
    readonly particles: Set<string>;
    // (round OWNPARTICLES, D-153) THUG1's own particle textures (thug1_particle_textures.ts): THUG1's Data, the loads of
    // its game scripts (the start-up's permanent list), the textures it loads and names as a texture over all its
    // scripts - every level's too - by checksum (and by name), and the translators' renames to thug1_<name>
    readonly thug1Data: string;
    readonly startupParticleLoads: string[];
    readonly ownParticles: ReadonlyMap<number, string>;
    readonly particleRenames: Record<string, string>;
    readonly sounds = new Set<string>();
    readonly skeletons = new Set<number>();
    readonly models = new Set<string>(); // (THUG2's Data\models, and THUGPRO's own models added by the converter)
    readonly thug2Models: ReadonlySet<string>; // (THUG2's Data\models alone)
    readonly shared: scriptPort.Source[] = [];
    // (round T1GAP5) the same files as they are: what thug1_prefixes.ts reads the prefix= texts from
    readonly sharedData: Uint8Array[] = [];
    // THUG1's driving scripts installed as THUG2's (PC-THUG1-22 - thug1_levels.drivingScripts): callable by the scripts
    // of the levels whose drivable cars the change keeps (passed to portScripts as extraProvided)
    readonly driving = new Set<number>();
    // (folders with a models\ folder of models THUG2 hasn't - THUGPRO's, TPN-THUG1-1: thugpro_new.ts - besides Data\models)
    readonly extraRoots: string[] = [];
    // THUG1's own people (thug1_peds.ts); null: THUG2's people on THUG1's peds' places, as before (--thug2-peds)
    readonly peds: Thug1Peds | null;
    // THUG1's own models for the objects whose model THUG2 hasn't (thug1_models.ts), the skeletons THUG2 doesn't load
    // and THUG1's animals (thug1_animals.ts - with THUG1's own people only)
    readonly thug1Models: Thug1Models;
    readonly thug1Skeletons: Thug1Skeletons;
    readonly animals: Thug1Animals | null;

    // faceFlags: a collision face's flags for THUG2 (the levels' rule, thug1_levels.faceFlags) - for the models' collision
    constructor(thug2: string, qbPre: string, ownPeds = true, faceFlags: (flags: number) => number = (f) => f) {
        this.thug2 = new scriptPort.Thug2(thug2);
        this.root = thug2;
        this.assets = new pedsCars.Thug2Assets(thug2);
        const data = path.join(thug2, "Data");
        const suffix = ".img.xbx";
        this.particles = new Set(
            fs
                .readdirSync(path.join(data, "images", "particles"))
                .filter((f) => f.toLowerCase().endsWith(suffix))
                .map((f) => f.toLowerCase().slice(0, -suffix.length)),
        );
        for (const rel of walkFiles(path.join(data, "sounds"))) {
            if (rel.toLowerCase().endsWith(".snd")) this.sounds.add(rel.slice(0, -4).toLowerCase());
        }
        // The skeletons THUG2 loads (scripts\game\skeleton.qb's LoadSkeleton ... <name>): an object with any other
        // skeleton crashes being made (0x004A3D30 on a null - THUG1 Hawaii's bus, skeleton car_6) unless the level
        // loads it (round THUG1ALL: THUG1's own, Thug1Skeletons).
        const blob = prx.find(path.join(thug2, "Data", "pre", "qb_scripts.prx"), "scripts\\game\\skeleton.qb");
        const toks = blob ? [...qb.tokens(blob, true)] : [];
        const load = checksum("LoadSkeleton");
        toks.forEach(([, t, p], k) => {
            if (t === 0x16 && scriptPort.u32(p) === load) {
                for (const [, t2, p2] of toks.slice(k + 1, k + 8)) {
                    if (t2 === 0x01 || t2 === 0x02) break;
                    if (t2 === 0x16 && scriptPort.u32(p2) !== checksum("name")) this.skeletons.add(scriptPort.u32(p2));
                }
            }
        });
        for (const rel of walkFiles(path.join(data, "models"))) {
            if (rel.toLowerCase().endsWith(".mdl.xbx")) this.models.add(rel.slice(0, -4).toLowerCase());
        }
        this.thug2Models = new Set(this.models);
        for (const [name, source] of prx.entries(qbPre, (n) => n.toLowerCase().endsWith(".qb"))) {
            const label = path.win32.basename(name.replaceAll("/", "\\")).toLowerCase();
            try {
                this.shared.push(new scriptPort.Source(source, label, true));
                this.sharedData.push(source);
            } catch (e) {
                // (Python: KeyError, ValueError, IndexError)
                if (!(e instanceof RangeError)) throw e;
            }
        }
        // (round OWNPARTICLES) THUG1's own particle textures, over its game scripts and every level's (Data\pre\<level>.pre's
        // .qb files)
        this.thug1Data = path.dirname(path.dirname(qbPre));
        this.startupParticleLoads = thug1Particles.loads(this.shared);
        const levelQbs: scriptPort.Source[] = [];
        for (const pre of fs.readdirSync(path.dirname(qbPre)).sort()) {
            if (!pre.toLowerCase().endsWith(".pre") || pre.toLowerCase() === path.basename(qbPre).toLowerCase())
                continue;
            for (const [name, source] of prx.entries(path.join(path.dirname(qbPre), pre), (n) =>
                n.toLowerCase().endsWith(".qb"),
            )) {
                try {
                    levelQbs.push(new scriptPort.Source(source, name.toLowerCase(), true));
                } catch (e) {
                    if (!(e instanceof RangeError)) throw e;
                }
            }
        }
        const own = thug1Particles.ownTextures([...this.shared, ...levelQbs]);
        this.ownParticles = new Map(own.map((n) => [checksum(n), n]));
        this.particleRenames = thug1Particles.ownTextureRenames([...this.shared, ...levelQbs]);
        this.peds = ownPeds
            ? new Thug1Peds(path.dirname(qbPre), {
                  thug2Globals: this.thug2.globals,
                  thug2Anims: this.thug2.anims,
                  qbScripts: path.join(thug2, "Data", "pre", "qb_scripts.prx"),
              })
            : null;
        const pre = path.dirname(qbPre);
        this.thug1Skeletons = new Thug1Skeletons(pre);
        this.thug1Models = new Thug1Models(pre, faceFlags, (s) => this.thug1Skeletons.bones(s));
        this.animals = this.peds === null ? null : new Thug1Animals(this.thug1Skeletons, this.peds, this.thug1Models);
    }

    modelScriptRefs(model: string): Map<number, string> {
        // The scripts a THUG2 model's own qb hands out as gap / trick scripts (Data\models\<model>.qb: THUG2 ships
        // THUG1's cars with their rails and car-hop triggers - veh_cab_ny's gapscript=NY_Goal_BurningTaxi_Got1, a
        // THUG1 Manhattan goal script): {checksum: name}. The level has to define them - the loader's gap scan follows
        // every gap script of every trigger script and reads through a null for one that isn't there.
        const k = model.toLowerCase().replaceAll("/", "\\");
        let refs = this.modelRefs.get(k);
        if (refs === undefined) {
            refs = new Map();
            // (the model's source - modelSource: THUG2's, else THUG1's own - thug1_models.ts, its .qb as THUG1 has it -,
            // else THUGPRO's)
            let file = path.join(this.root, "Data", "models", `${withoutExtension(k)}.qb`);
            const own = this.modelSource(model) === "thug1" ? this.thug1Models.qb(model) : null;
            for (const extra of this.extraRoots) {
                const other = path.join(extra, "models", `${withoutExtension(k)}.qb`);
                if (!fs.existsSync(file) && fs.existsSync(other)) file = other;
            }
            if (own !== null || (this.modelSource(model) !== "thug1" && fs.existsSync(file))) {
                const toks = [...qb.tokens(own ?? fs.readFileSync(file), true)];
                const text = new Map<number, string>();
                for (const [, t, p] of toks) {
                    if (t === 0x2b) text.set(scriptPort.u32(p), decodeLatin1(p.subarray(4, p.length - 1)));
                }
                const keys = new Set(["gapscript", "trickscript", "scr"].map(checksum));
                for (let i = 0; i < toks.length - 2; i++) {
                    if (
                        toks[i]![1] === 0x16 &&
                        keys.has(scriptPort.u32(toks[i]![2])) &&
                        toks[i + 1]![1] === 0x07 &&
                        toks[i + 2]![1] === 0x16
                    ) {
                        const value = scriptPort.u32(toks[i + 2]![2]);
                        refs.set(value, text.get(value) ?? `#${hex8(value)}`);
                    }
                }
            }
            this.modelRefs.set(k, refs);
        }
        return refs;
    }

    modelExists(model: qb.QbValue | undefined): boolean {
        return typeof model === "string" && this.models.has(model.toLowerCase().replaceAll("/", "\\"));
    }

    // Where a node's model comes from (round THUG1ALL): THUG2's Data\models where THUG2 has it (THUG2 ships most of
    // THUG1's cars), else THUG1's own (thug1_models.ts), else THUGPRO's (TPN-THUG1-1, read from its install), else none.
    modelSource(model: qb.QbValue | undefined): "thug2" | "thug1" | "thugpro" | null {
        if (typeof model !== "string") return null;
        const key = modelKey(model);
        if (this.thug2Models.has(key)) return "thug2";
        if (this.thug1Models.has(key)) return "thug1";
        return this.models.has(key) ? "thugpro" : null;
    }
}

export function objectContext(node: Struct, names: ReadonlyMap<number, string>): scriptPort.Context | null {
    const cls = nodes.classOf(node, names);
    if (cls === "levelobject") return node.hasFlag("bouncy") ? scriptPort.BOUNCY : scriptPort.OBJECT;
    if (cls === "gameobject") return scriptPort.OBJECT;
    if (cls === "pedestrian") return scriptPort.PED;
    if (cls === "vehicle") return scriptPort.VEHICLE;
    return null;
}

export class NodePass {
    // THUG1's nodes for THUG2 (see the top): each node in its place (placeholders for those left out), the ones kept
    // whole (asIs for nodes.convertNodes), the objects' contexts by name and counts.
    readonly port: Thug1Port;
    readonly names: Map<number, string>;
    readonly sectors: ReadonlySet<number>; // the converted scene's sector checksums (a LevelObject is drawn from the sector of its name)
    readonly asIs = new Set<Struct>();
    readonly objects = new Map<number, scriptPort.Context>();
    readonly counts = new Map<string, number>();
    readonly particleTextures = new Set<string>();
    // (round OWNPARTICLES) the kept particle objects' textures that are THUG1's own (named thug1_<name>: the level loads
    // them with the rest of THUG1's own - thug1_particle_textures.ts)
    readonly ownParticleTextures = new Set<string>();
    readonly extraAnims = new Set<string>();
    // THUG1's own people (thug1_peds.ts): the sexes placed (false: men, true: women), the load scripts of their THUG1
    // animation sets (Extra_Anims), the animations their nodes name (DefaultAnimName)
    readonly ownSexes = new Set<boolean>();
    readonly ownSkaters = new Set<boolean>(); // (the sexes with skating peds)
    readonly ownExtras = new Map<string, string>();
    readonly ownMore = new Set<number>();
    // (and the anim-list globals made for their Ped_InitAI calls: name -> NeverScript; the peds that got THUG2's)
    readonly ownGlobals = new Map<string, string>();
    thug2Peds = 0;
    // (round THUG1ALL) the skeletons the level loads that THUG2 doesn't (ours: THUG1_<name>), the animals' set scripts
    // (name -> NeverScript), and the animations each object can play by name (animals: their set's; THUG1's own people:
    // every animation of their sex THUG1 has - thug1_peds.ts, loaded when a kept statement names it): AnimCommands
    readonly skeletons = new Set<string>();
    readonly animalSets = new Map<string, string>();
    readonly nodeAnims = new Map<number, ReadonlySet<number>>();

    // Whether a name is an animation of one of the level's animals' sets.
    isAnimalAnim(name: number): boolean {
        for (const [node, set] of this.nodeAnims) if (this.animalNodes.has(node) && set.has(name)) return true;
        return false;
    }
    readonly animalNodes = new Set<number>();
    readonly modelRefs = new Map<number, string>(); // the gap / trick scripts the kept objects' THUG2 models name
    readonly kept: qb.QbValue[];
    // (THUGPRO's own nodes - TPN-THUG1-2, thugpro_new.ts: THUG2 nodes already, kept whole as they are)
    readonly forced: ReadonlySet<Struct>;

    // (round T1BRING2) the objects THUG1's collision file has (by name): a LevelObject node with no scene sector that has one
    // is collision only - THUG2 makes those from a LevelGeometry node (a LevelObject draws from its sector's geometry)
    readonly collisionObjects: ReadonlySet<number>;
    readonly level: string; // THUG1's level code (its random people's parts are the level's: thug1_peds.ts)

    constructor(
        port: Thug1Port,
        array: readonly qb.QbValue[],
        names: Map<number, string>,
        sectors: ReadonlySet<number>,
        forced: ReadonlySet<Struct> = new Set(),
        level = "",
        collisionObjects: ReadonlySet<number> = new Set(),
    ) {
        this.collisionObjects = collisionObjects;
        this.port = port;
        this.level = level;
        this.names = names;
        this.sectors = sectors;
        this.forced = forced;
        this.kept = array.map((n) => this.node(n));
    }

    count(what: string): void {
        this.counts.set(what, (this.counts.get(what) ?? 0) + 1);
    }

    whole(node: Struct, what: string): Struct {
        const s = new Struct([...node.entries]);
        this.asIs.add(s);
        this.count(what);
        const name = node.get("Name");
        const context = objectContext(node, this.names);
        if (context && name instanceof Name) this.objects.set(name.value, context);
        return s;
    }

    leftOut(what: string): Struct {
        this.count(`left out: ${what}`);
        return placeholder(this.names);
    }

    private addRefs(model: string): void {
        for (const [k, v] of this.port.modelScriptRefs(model)) this.modelRefs.set(k, v);
    }

    node(node: qb.QbValue): qb.QbValue {
        if (!(node instanceof Struct)) return node;
        const n = this.names;
        const cls = nodes.classOf(node, n);
        if (["restart", "railnode", "levelgeometry", "genericnode"].includes(cls)) return node; // (nodes.convertNodes' own handling)
        if (this.forced.has(node)) {
            const s = this.whole(node, "THUGPRO's own nodes (TPN-THUG1-2)");
            const model = s.get("model") ?? s.get("Model");
            if (typeof model === "string" && model.toLowerCase() !== "none") this.addRefs(model);
            // (their animation sets loaded too - THUGPRO's load_level_anims isn't ours: Venice's 3 seagulls, THUG2's
            // anl_seagull set, played `default` from a set never loaded - FrameIndex on null, 0x00482BA2)
            for (const key of ["AnimName", "Extra_Anims"]) {
                const anim = s.get(key);
                if (!(anim instanceof Name)) continue;
                if (this.port.thug2.scripts.has(anim.value))
                    this.extraAnims.add(textOf(anim, n) || qb.nameText(anim.value, n));
                else this.count(`THUGPRO's own nodes: ${key} not THUG2's (not loaded)`);
            }
            return s;
        }
        if (["waypoint", "proximnode", "emitterobject"].includes(cls)) return this.whole(node, `${cls}s`);
        if (cls === "levellight") {
            // (THUG1's dynamic lights - Pos, Brightness, Inner / OuterRadius, Color, ExcludeLevel / ExcludeSkater - are
            // THUG2's LevelLight nodes key for key; THUG2's own levels have 60-230 of them, and THUGPRO's ports run with
            // THUG1's exactly as they are. THUG2's carry ExcludeGeometry / RenderToViewport / SelectRenderOnly too,
            // THUG1's don't: kept as THUG1 has them.)
            return this.whole(node, "level lights");
        }
        if (cls === "climbingnode") {
            // (TrickObject / Cluster kept: the graffiti code copes with a node whose sector the scene hasn't)
            return this.whole(node, "climbing nodes");
        }
        if (cls === "levelobject") {
            const name = node.get("Name");
            if (name instanceof Name && !this.sectors.has(name.value) && this.collisionObjects.has(name.value)) {
                // (collision only - THUG1's invisible blockers a script turns on and off by Create / Kill: IC_CharlesCollision;
                // THUG2's form of those is a LevelGeometry node with no sector, whose Create / Kill portScripts keeps)
                const s = new Struct([...node.entries]);
                s.set("Class", nameOf(n, "LevelGeometry"));
                this.count("moving objects without a sector, only collision: made geometry nodes");
                return s;
            }
            if (!(name instanceof Name && this.sectors.has(name.value)))
                return this.leftOut("moving objects without a sector");
            const s = this.whole(node, node.hasFlag("bouncy") ? "bouncy objects" : "moving objects");
            const sound = s.get("SoundType");
            if (sound instanceof Name && !this.port.thug2.globals.has(sound.value)) s.remove("SoundType");
            return s;
        }
        if (cls === "pedestrian") return this.pedestrian(node);
        if (cls === "vehicle" || cls === "gameobject") {
            // (round THUG1ALL: the model from modelSource - THUG2's, else THUG1's own converted, else THUGPRO's; the
            // skeleton THUG2's, else THUG1's own brought - ownSkeleton)
            const what = cls === "vehicle" ? "vehicles" : "game objects";
            const model = node.get("model");
            const named = typeof model === "string" && model.toLowerCase() !== "none";
            const source = named ? this.port.modelSource(model) : null;
            const skeleton = node.get("SkeletonName");
            if (
                named &&
                source === "thug1" &&
                this.port.thug1Models.bring(model, skeleton instanceof Name ? skeleton.value : null) === null
            )
                return this.leftOut(`${what} (THUG1's model doesn't convert)`);
            if (named && source === null) {
                if (cls === "vehicle") return this.leftOut("vehicles (model in neither game)");
                // (a game object whose model neither game has stays as a node without a model, model="none", with its
                // trigger script: how THUGPRO's ports have them. PC-THUG1-8)
                const s = this.whole(node, "game objects (model in neither game: model none)");
                s.set("model", "none");
                return s;
            }
            const ours = this.skeletonFor(node);
            if (ours === null) return this.leftOut(`${what} (skeleton in neither game)`);
            const s = this.whole(node, source === "thug1" ? `${what} (THUG1's own model)` : what);
            if (ours !== undefined) s.set("SkeletonName", nameOf(this.names, ours));
            if (named) this.addRefs(model);
            return s;
        }
        if (cls === "particleobject") {
            // (round OWNPARTICLES, D-153: a texture of THUG1's own is THUG1's, thug1_<name> - its level loads it;
            // otherwise THUG2's of the name, as before)
            const texture = node.get("Texture");
            const own = texture instanceof Name ? this.port.ownParticles.get(texture.value) : undefined;
            if (own !== undefined) {
                this.ownParticleTextures.add(own);
                const s = this.whole(node, "particles (THUG1's own texture)");
                s.set("Texture", new Name(checksum(thug1Particles.ownParticleTextureName(own))));
                this.names.set(
                    checksum(thug1Particles.ownParticleTextureName(own)),
                    thug1Particles.ownParticleTextureName(own),
                );
                return s;
            }
            const text = textOf(texture, n).toLowerCase();
            if (!this.port.particles.has(text)) return this.leftOut("particles (texture not in THUG2)");
            this.particleTextures.add(text);
            return this.whole(node, "particles");
        }
        return this.leftOut(cls || "?");
    }

    // The node's skeleton (round THUG1ALL, D-48): undefined - none, or THUG2's (its skeleton.qb loads it); else THUG1's
    // own file, brought and loaded by the level (thug1_animals.ts Thug1Skeletons): our name for it, which the node
    // names then; null when neither game has it.
    skeletonFor(node: Struct): string | null | undefined {
        const value = node.get("SkeletonName");
        if (value === undefined || (value instanceof Name && this.port.skeletons.has(value.value))) return undefined;
        if (!(value instanceof Name)) return null;
        const ours = this.port.thug1Skeletons.bring(value.value);
        if (ours === null) return null;
        this.skeletons.add(ours);
        this.count("objects on a skeleton THUG2 doesn't load: THUG1's own");
        return ours;
    }

    pedestrian(node: Struct): Struct {
        const n = this.names;
        const skeleton = textOf(node.get("SkeletonName"), n).toLowerCase();
        const animals = this.port.animals;
        if (animals?.isAnimal(node)) {
            // (round THUG1ALL, D-49: THUG1's animals - its peds on skeletons other than its people's - as themselves:
            // THUG1's skeleton, model and animation set, thug1_animals.ts)
            const animal = animals.animal(node);
            if (animal === null) return this.leftOut("animal peds (not converted: thug1_animals.ts failures)");
            return this.animal(node, animal);
        }
        if (!["thps5_human", "thps6_human", "ped_female", ""].includes(skeleton)) {
            // (a ped on a skeleton THUG1 doesn't load: THUG2's ped AI would play human animations on it - one the
            // skeleton's set hasn't crashes the game, 0x00482BA0 on a null)
            return this.leftOut("peds on a skeleton THUG1 doesn't load");
        }
        const own = this.ownPed(node, skeleton);
        if (own !== null) return own;
        this.thug2Peds += 1;
        const s = this.whole(node, "peds");
        if (skeleton === "thps5_human" || skeleton === "") {
            // (THUG2's humans: THPS6_human; THUG1's THPS5_human animations aren't loaded)
            s.remove("SkeletonName");
            s.entries.push([nameOf(n, "SkeletonName"), nameOf(n, HUMAN[0])]);
            s.remove("AnimName");
            s.entries.push([nameOf(n, "AnimName"), nameOf(n, HUMAN[1])]);
        }
        const profile = s.get("profile");
        if (!(profile instanceof Name && this.port.assets.profileExists(textOf(profile, n)))) {
            const female = skeleton.includes("female") || textOf(s.get("Type"), n).toLowerCase().includes("_f_");
            s.remove("profile");
            s.entries.push([nameOf(n, "profile"), nameOf(n, female ? "random_female_profile" : "random_male_profile")]);
            this.count("peds given a THUG2 profile");
        }
        // (the skeleton and animations the THUG2 profile's model is rigged to - a woman's on THPS6_human is twisted:
        // thug2-level-converter-core/level_port/ped_rigs.ts; its animations then go in load_level_anims below)
        if (pedRigs.fixPedRigs([s], n, (v) => this.port.assets.femaleRigs.has(v)).changed.length)
            this.count("peds given their profile's skeleton");
        const anim = s.get("AnimName");
        if (anim instanceof Name) {
            if (this.port.thug2.scripts.has(anim.value))
                this.extraAnims.add(textOf(anim, n) || qb.nameText(anim.value, n));
            else s.remove("AnimName");
        }
        const extra = s.get("Extra_Anims");
        if (extra instanceof Name) {
            if (this.port.thug2.scripts.has(extra.value)) {
                this.extraAnims.add(textOf(extra, n) || qb.nameText(extra.value, n));
            } else {
                s.remove("Extra_Anims");
            }
        }
        return s;
    }

    // A THUG1 animal (thug1_animals.ts): the node as THUG1 has it, on our names for its skeleton, set and model.
    animal(node: Struct, animal: Animal): Struct {
        const n = this.names;
        const s = this.whole(node, "animals as THUG1's own (skeleton, model, animations)");
        s.set("SkeletonName", nameOf(n, animal.skeleton));
        s.set("AnimName", nameOf(n, animal.anims));
        s.set("model", animal.model);
        this.skeletons.add(animal.skeleton);
        const set = this.port.animals!.script(animal);
        this.animalSets.set(animal.anims, set);
        const name = node.get("Name");
        if (name instanceof Name) {
            this.nodeAnims.set(name.value, this.port.animals!.anims(animal));
            this.animalNodes.add(name.value);
        }
        return s;
    }

    // A ped as THUG1's own person (thug1_peds.ts): its profile's models, THUG1's skeleton and animations - or null when
    // THUG1 hasn't the profile or a model can't be brought (the ped gets THUG2's then).
    ownPed(node: Struct, skeleton: string): Struct | null {
        const peds = this.port.peds;
        const n = this.names;
        const profile = node.get("profile");
        const nodeName = node.get("Name");
        if (peds === null || !(profile instanceof Name)) return null;
        const who = textOf(nodeName, n) || String(profile.value);
        const own = peds.resolve(profile.value, who, skeleton === "ped_female", this.level);
        if (own === null) return null;
        const s = this.whole(node, "peds");
        this.count("peds as THUG1's own people");
        s.set("profile", nameOf(n, own.profile));
        pedRigs.fixPedRigs(
            [s],
            n,
            () => false,
            () => own.rig,
        );
        this.ownSexes.add(own.rig === pedRigs.THUG1_FEMALE);
        // (the animations he can play: every one THUG1 has for his sex - AnimCommands; loaded when a kept statement
        // names it, scriptAnims)
        if (nodeName instanceof Name)
            this.nodeAnims.set(nodeName.value, new Set(peds.catalogueOf(own.rig === pedRigs.THUG1_FEMALE).keys()));
        if (own.skater) this.ownSkaters.add(own.rig === pedRigs.THUG1_FEMALE);
        const extra = s.get("Extra_Anims");
        s.remove("Extra_Anims");
        if (extra instanceof Name) {
            const made = peds.extraScript(extra.value);
            if (made !== null) {
                this.ownExtras.set(made[0], made[1]);
                s.entries.push([nameOf(n, "Extra_Anims"), nameOf(n, made[0])]);
            }
        }
        const defaultAnim = s.get("DefaultAnimName");
        if (defaultAnim instanceof Name) this.ownMore.add(defaultAnim.value);
        return s;
    }
}

// (round THUG1ALL) Who runs each script: the nodes whose trigger script reaches it through the calls of the scripts
// (any script a script names - called, spawned, passed on), NOT_ANIMATED for a script the skater's nodes (runsBy),
// the level structure's scripts or a kill reach. script -> node names.
// (round T1BRING2) The names a script calls a member of the motion components on (`<name>:Obj_MoveToRelPos`, Obj_RotY,
// Obj_FollowPathLinked...: THUG2's own table says which members those are) - the objects the level moves.
export function movedObjects(sources: readonly scriptPort.Source[], thug2: scriptPort.Thug2): Set<number> {
    const motion = new Set(scriptPort.MOTION_COMPONENTS);
    const out = new Set<number>();
    for (const s of sources) {
        for (const body of s.scripts.values()) {
            body.forEach((t, k) => {
                const m = body[k + 2];
                if (t.t !== 0x16 || body[k + 1]?.t !== 0x42 || m?.t !== 0x16) return;
                const components = thug2.members.get(m.name()!);
                if (components?.length && components.every((c) => motion.has(c))) out.add(t.name()!);
            });
        }
    }
    return out;
}

export function scriptRunners(
    sources: readonly scriptPort.Source[],
    converted: readonly Struct[],
    names: ReadonlyMap<number, string>,
    kills: ReadonlyMap<number, string>,
    struct: Struct | undefined,
): Map<number, Set<number>> {
    const bodies = new Map<number, scriptPort.Tok[]>();
    for (const s of sources) for (const [k, v] of s.scripts) bodies.set(k, v);
    const calls = new Map<number, Set<number>>();
    for (const [k, body] of bodies) {
        const out = new Set<number>();
        for (const t of body) if (t.t === 0x16 && t.name() !== k && bodies.has(t.name()!)) out.add(t.name()!);
        calls.set(k, out);
    }
    const runners = new Map<number, Set<number>>();
    const reach = (root: number, runner: number): void => {
        const todo = [root];
        while (todo.length) {
            const s = todo.pop()!;
            const set = runners.get(s) ?? new Set<number>();
            runners.set(s, set);
            if (set.has(runner)) continue;
            set.add(runner);
            for (const c of calls.get(s) ?? []) todo.push(c);
        }
    };
    for (const node of converted) {
        const script = node.get("TriggerScript");
        const name = node.get("Name");
        if (!(script instanceof Name) || kills.has(script.value)) continue;
        const animated = objectContext(node, names) !== null && name instanceof Name;
        reach(script.value, animated ? (name as Name).value : NOT_ANIMATED);
    }
    for (const key of ["startup_script", "setup_script", "goals_script"]) {
        const value = struct?.get(key);
        if (value instanceof Name) reach(value.value, NOT_ANIMATED);
    }
    return runners;
}

export function runsBy(node: Struct, names: ReadonlyMap<number, string>): scriptPort.Context {
    // Who runs a node's trigger script: the skater (sectors, rails, climbing nodes, proximity nodes), the object
    // itself, or nobody.
    const cls = nodes.classOf(node, names);
    if (["levelgeometry", "railnode", "climbingnode", "proximnode"].includes(cls)) return scriptPort.SKATER;
    return objectContext(node, names) ?? scriptPort.NONE;
}

export interface PortedScripts {
    scripts: Map<number, Buffer>;
    globalsText: string;
    starts: Map<string, string>; // startup_script / setup_script kept: key -> name
    report: string;
    translator: Thug1Translator;
}

export function portScripts(
    port: Thug1Port,
    levelSources: readonly scriptPort.Source[],
    converted: readonly Struct[],
    array: readonly qb.QbValue[],
    kills: ReadonlyMap<number, string>,
    names: Map<number, string>,
    struct: Struct | undefined,
    extraProvided: Iterable<number> = [], // (scripts the level gets otherwise: THUGPRO's, TPN-THUG1-3 - thugpro_new.ts)
    wonGoals: Iterable<number> = [], // (goals counted as won: PC-THUG1-22 - drivable_cars.ts)
    made: NodePass | null = null, // (THUG1's own people: their Ped_InitAI anim lists - ownPedRewrites)
): PortedScripts {
    // The scripts brought along (see the top). Returns the scripts {name: THUG2 bytes}, the THUG1 globals they use as
    // NeverScript text, the level structure's startup / setup script names kept, the report line. Trigger scripts not
    // brought along are taken off their nodes.
    const named = (x: qb.QbValue): x is Struct => x instanceof Struct && x.get("Name") instanceof Name;
    const nameValue = (x: Struct): number => (x.get("Name") as Name).value;
    const allNames = new Set(array.filter(named).map(nameValue));
    const nodeNames = new Set(converted.filter(named).map(nameValue));
    const objects = new Map<number, scriptPort.Context>();
    for (const x of converted) {
        const context = objectContext(x, names);
        if (named(x) && context) objects.set(nameValue(x), context);
    }
    // (the kill scripts the node array writes - those a kept node triggers, nodes.nodeArrayNs. Another script found to
    // kill - spawned or called by a script, not a node's TriggerScript - is brought along as a script with its own kill
    // (ownKills): Hollywood's SE_SqushPlayer, the moving quarter pipe's squash rect (`skater:sk3_killskater
    // nodename=TRG_02` every 15 frames while the skater is inside), as THUG1's SE.pre SE_scripts.qb and THUGPRO's
    // HH_scripts.prx hh_scripts.qb have it. Round FIX: provided, it was written nowhere - SE_QP_Move spawned a script
    // the level hasn't.)
    const triggered = new Set<number>();
    for (const n of converted) {
        const t = n.get("TriggerScript");
        if (t instanceof Name && kills.has(t.value)) triggered.add(t.value);
    }
    const provided = new Set([
        ...triggered,
        ...["LoadTerrain", "LoadAllParticleTextures", "load_level_anims"].map(checksum),
        ...extraProvided,
    ]);
    // (round REACH6: geometry nodes without a scene sector need nothing here - the engine looks the sector up checked,
    // so Visible / Invisible / Create / Kill / Shatter of one are kept as THUG1 wrote them; collision-only ones'
    // Create / Kill were the half kept before)
    // (round THUG1ALL: who runs each script, for its ped animation commands - AnimCommands)
    const sources = [...port.shared, ...levelSources];
    const animCommands: AnimCommands | null =
        made === null
            ? null
            : {
                  runners: scriptRunners(sources, converted, names, kills, struct),
                  anims: made.nodeAnims,
                  isAnim: (a) => port.thug2.anims.has(a) || (port.peds?.isAnim(a) ?? false) || made.isAnimalAnim(a),
              };
    // (round PORTGAP: from every THUG1 script file but the skater's - core gameScriptFile; before, the level's own and the
    // designers' shared files, SHARED_SOURCES)
    const tr = new Thug1Translator(sources, port.thug2, scriptPort.gameScriptFile, nodeNames, allNames, names, {
        // (round PORTGAP 4: every global THUG1's scripts bring is THUG1's own copy, thug1_global_<name> - no bare
        // source global can be a THUG2 name -, and THUG1's state, a global of its own files its scripts change, one for
        // every level: core scopeGlobals / levelLabels)
        scopeGlobals: "thug1",
        levelLabels: [LEVEL],
        provided,
        objects,
        menus: roomMenus(struct, sources),
        leftOut: LEFT_OUT,
        leftOutPrefixes: LEFT_OUT_PREFIXES,
        animCheck: true,
        keptIn: KEPT_IN,
        ownKills: [...kills.keys()].filter((k) => !triggered.has(k)),
        strictConditions: true,
        // (THUG1's ProximNodes are kept as THUG2's: their scripts' `if inside` is THUG2's Inside command)
        proximInside: true,
        sounds: port.sounds,
        wonGoals,
        animCommands,
        rewrites: made === null ? null : ownPedRewrites(made),
        // (round OWNPARTICLES, D-153: THUG1's own particle textures, thug1_<name> - thug1_particle_textures.ts)
        // (round FSMENUS2, D-189: and the level's calls of a helper of THUG2's pause menu THUG1 defines - a panel, a
        // fade, the rain's pause... (core menu_screens.ts: no screen) - THUG1's, under its own name thug1_src_<name>,
        // which the content pipeline's level layer brings; THUG2's pause menu keeps THUG2's)
        renames: menuScreens.addedRenames(
            port.particleRenames,
            menuScreens.ownHelperRenames("thug1", menuScreens.thug2MenuDefinitions(port.thug2.root), (n) =>
                port.shared.some((s) => s.scripts.has(n)),
            ),
        ),
    });
    const roots: [number, scriptPort.Context][] = [];
    for (const node of converted) {
        const script = node.get("TriggerScript");
        if (script instanceof Name && !kills.has(script.value)) roots.push([script.value, runsBy(node, names)]);
    }
    const starts: [string, number][] = [];
    // (goals_script too, as THUGPRO's level structures name it: THUG1's <LV>_Goals, its multiplayer game modes' goals)
    for (const key of ["startup_script", "setup_script", "goals_script"]) {
        const value = struct?.get(key);
        if (value instanceof Name && tr.canBring(value.value)) {
            starts.push([key, value.value]);
            roots.push([value.value, scriptPort.NONE]);
        }
    }
    // (round REACH-T1SCRIPTS) The scripts THUG2's engine runs on an object from its node's other keys, brought with who
    // runs them: a waypoint's path script (SpawnObjScript / SwitchObjScript, on what arrives - core path_spawns; kept
    // for the walkers that can run it, taken off otherwise, as THPS4's and THAW's ports do), a ped waypoint's
    // RunScriptName, a rigid body's CollideScript... (OBJECT_SCRIPT_KEYS). THUG1's cars' end-of-path scripts (VC's
    // VC_veh_st*_endpath), its skater peds' path scripts and the snowmen's collide scripts were named on the nodes and
    // never brought.
    const usable = (script: number, context: scriptPort.Context): boolean =>
        tr.scriptAvailable(script) && (!port.thug2.scripts.has(script) || tr.thug2ScriptOk(script, [context]));
    const spawns = pathSpawns.planSpawns(converted, names, usable);
    roots.push(...spawns.roots);
    const spawnsDropped = pathSpawns.dropSpawns(spawns);
    const objectScripts = pathSpawns.objectScriptRoots(converted);
    for (const [script, context] of objectScripts) roots.push([script, context]);
    // (round TRIGGERONLY: every script of the level's TriggerScripts list, run or not - THUG1's engine never reads the
    // list; brought with it, a script no kept node runs as THUG1's leftover: core keptRoots)
    const triggerContexts = new Map<number, scriptPort.Context>();
    for (const node of converted) {
        const script = node.get("TriggerScript");
        if (script instanceof Name && !triggerContexts.has(script.value))
            triggerContexts.set(script.value, runsBy(node, names));
    }
    // (round TWIN7) The level's scripts a name built at run time can be (builtNameRoots): THUG1's car_begin_driving_run
    // runs `FormatText ChecksumName=ReadyLevelScript "%l_KillVehicles" l=<level_prefix>` - New Jersey's NJ_KillVehicles,
    // which clears the race pieces and the peds for the drive - and no name reached it
    const prefix = struct?.get("level");
    const built = typeof prefix === "string" && prefix !== "" ? builtNameRoots(sources, levelSources, prefix) : [];
    const builtRoots = built.filter((k) => !roots.some(([r]) => r === k) && tr.canBring(k));
    for (const k of builtRoots) roots.push([k, scriptPort.ANY_OBJECT]);
    if (made !== null && builtRoots.length)
        made.counts.set("scripts only a built name reaches (FormatText ChecksumName)", builtRoots.length);
    const kept = tr.keptRoots(scriptPort.TRIGGER_SCRIPTS, triggerContexts);
    let out = tr.run(roots, kept);
    // (round REACH-T1SCRIPTS) A script a brought global's value names - handed to a script that runs it: VC's
    // `Van_televator goingup_params`, whose `SpawnSound <sound>` runs goingup_params' sound=VC_SFX_ElevatorUndergroundGoingUp01;
    // a ped's anim list's {script_name=FL_Create_Bottle} - run by an object not known here: brought as the career brings
    // them (thug1_career.ts), for any of the level's objects, to a fixed point.
    const rootSet = new Set(roots.map(([r]) => r));
    for (let round = 0; round < 20; round++) {
        const more: [number, scriptPort.Context][] = [];
        const visit = (value: qb.QbValue): void => {
            if (value instanceof Name) {
                if (!rootSet.has(value.value) && tr.where.has(value.value) && tr.canBring(value.value)) {
                    rootSet.add(value.value);
                    more.push([value.value, scriptPort.ANY_OBJECT]);
                }
            } else if (Array.isArray(value)) value.forEach(visit);
            else if (value instanceof Struct) for (const [, v] of value.entries) visit(v);
        };
        for (const g of tr.usedGlobals) {
            const value = tr.globals.get(g);
            if (value !== undefined) visit(value);
        }
        if (!more.length) break;
        roots.push(...more);
        out = tr.run(roots, kept);
    }
    const objectScriptsDropped = pathSpawns.dropObjectScripts(
        converted,
        (script) => out.has(script) || port.thug2.scripts.has(script) || provided.has(script),
    );
    if (made !== null) {
        made.counts.set("waypoint scripts kept (SpawnObjScript / SwitchObjScript)", spawns.kept);
        if (spawnsDropped) made.counts.set("waypoint scripts nothing can run (taken off)", spawnsDropped);
        if (objectScripts.length)
            made.counts.set("node object scripts (RunScriptName, CollideScript...)", objectScripts.length);
        if (objectScriptsDropped) made.counts.set("node object scripts not brought (taken off)", objectScriptsDropped);
    }
    if (made !== null && port.peds !== null && made.ownSexes.size) {
        // (every animation the brought scripts may have THUG1's people play: loaded for them - thug1_peds.ts)
        const globals = new Map<number, qb.QbValue>();
        for (const [k, v] of tr.globals) globals.set(k, v);
        // (the scripts peds run: their trigger scripts and what those call)
        const pedScripts = [...out].filter(([s]) => tr.contexts.get(s)?.has(scriptPort.PED)).map(([, code]) => code);
        for (const a of port.peds.scriptAnims(pedScripts, globals)) made.ownMore.add(a);
    }

    const available = (script: number): boolean =>
        out.has(script) || port.thug2.scripts.has(script) || provided.has(script);

    let dropped = 0;
    for (const node of converted) {
        const script = node.get("TriggerScript");
        if (script instanceof Name && !available(script.value)) {
            node.remove("TriggerScript");
            dropped += 1;
        }
    }
    const keptStarts = new Map<string, string>();
    for (const [key, value] of starts) if (out.has(value)) keptStarts.set(key, qb.nameText(value, names));
    // (a kept anim list is a note, not a statement left out)
    const leftOutNotes = [...tr.leftOut].filter(([k]) => !k.startsWith("anim list kept: "));
    const worst = leftOutNotes.sort((a, b) => b[1] - a[1]);
    let bytes = 0;
    for (const code of out.values()) bytes += code.length;
    let leftOutCount = 0;
    for (const [, v] of worst) leftOutCount += v;
    const startsText = [...keptStarts].map(([k, v]) => `${k} ${v}`).join(", ") || "no startup / setup script";
    // (round TWIN7, D-50: THUG1's own anim lists a statement names - kept (animListKept) or dropped, each with its count)
    const lists = (prefix: string): string =>
        [...tr.leftOut]
            .filter(([k]) => k.startsWith(prefix))
            .sort((a, b) => byCodePoint(a[0], b[0]))
            .map(([k, v]) => `${k.slice(prefix.length)} x${v}`)
            .join(", ") || "none";
    const report =
        `scripts: ${out.size} brought along (${bytes} bytes), ${dropped} trigger scripts not; ${startsText}; ` +
        `left out ${leftOutCount} statements: ${worst
            .slice(0, 15)
            .map(([k, v]) => `${k} x${v}`)
            .join(", ")}\n` +
        `  anim lists kept: ${lists("anim list kept: ")}; dropped: ${lists("anim list not in THUG2: ")}`;
    tr.scopeNodes(converted); // (round PORTGAP 4: the nodes name THUG1's globals by their declared names)
    return { scripts: out, globalsText: tr.globalsNs(), starts: keptStarts, report, translator: tr };
}

// The level's script loading THUG1's skeletons its objects are on (levelScriptsNs).
export const SKELETON_LOADS = "THUG1_load_skeletons";

const byCodePoint = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

// THUG1's Ped_InitAI walking animations (WalkAnims= / Walking_Anims= / Walk_Anims=) as THUG2's Anim_Types
// (thug1_peds.animTypes): only where every ped of the level is THUG1's own person (a THUG2 ped can't play THUG1's).
export const WALK_KEYS: ReadonlySet<number> = new Set(["WalkAnims", "Walking_Anims", "Walk_Anims"].map(checksum));

export function ownPedRewrites(made: NodePass): Map<number, (toks: scriptPort.Tok[]) => scriptPort.Tok[] | null> {
    const peds = made.port.peds;
    if (peds === null || !made.ownSexes.size || made.thug2Peds) return new Map();
    const rewrite = (toks: scriptPort.Tok[]): scriptPort.Tok[] => {
        const out: scriptPort.Tok[] = [];
        for (let k = 0; k < toks.length; k++) {
            const t = toks[k]!;
            const value = toks[k + 2];
            if (
                k > 0 &&
                t.t === 0x16 &&
                WALK_KEYS.has(t.name()!) &&
                toks[k + 1]?.t === 0x07 &&
                value !== undefined &&
                value.t === 0x16
            ) {
                const types = peds.animTypes(value.name()!);
                if (types !== null) {
                    const [name, text, anims] = types;
                    made.ownGlobals.set(name, text);
                    for (const a of anims) made.ownMore.add(a);
                    if (!made.names.has(checksum(name))) made.names.set(checksum(name), name);
                    out.push(scriptPort.nameTok(checksum(name), t.i));
                }
                k += 2;
                continue;
            }
            out.push(t);
        }
        return out;
    };
    return new Map([[checksum("Ped_InitAI"), rewrite]]);
}

// (round REACH-T1SCRIPTS; T1BRING2's open item) The animations THUG1's scripts play on one of the level's people by name -
// `<node>:Obj_PlayAnim Anim=X` (Obj_CycleAnim, PlayAnim) - in any of `sources`: the career's story tables play them on
// people no script of free skate's reaches (chapter_info.qb NJ_StageSwitch_2_2_to_3_1's `TRG_G_Collect4_Pro:Obj_PlayAnim
// anim=Ped_M_Idle1`), and the level's load is the one both modes share - a person plays only what the level loaded
// for its people (NodePass.ownMore). `people`: the nodes that are THUG1's own people; `isAnim`: an animation of theirs.
const PLAY_COMMANDS: ReadonlySet<number> = new Set(["Obj_PlayAnim", "Obj_CycleAnim", "PlayAnim"].map(checksum));
const ANIM_KEY = checksum(scriptPort.ANIMATION_KEY);
export function namedPeopleAnims(
    sources: readonly scriptPort.Source[],
    people: ReadonlySet<number>,
    isAnim: (a: number) => boolean,
): Set<number> {
    const out = new Set<number>();
    for (const s of sources)
        for (const body of s.scripts.values())
            body.forEach((tok, k) => {
                if (tok.t !== 0x16 || !people.has(tok.name()!) || body[k + 1]?.t !== 0x42) return;
                const command = body[k + 2]?.name();
                if (command === undefined || command === null || !PLAY_COMMANDS.has(command)) return;
                for (let i = k + 3; i < body.length && !scriptPort.EOL.includes(body[i]!.t); i++) {
                    const value = body[i + 2];
                    if (body[i]!.name() === ANIM_KEY && body[i + 1]?.t === 0x07 && value?.t === 0x16) {
                        const a = value.name()!;
                        if (isAnim(a)) out.add(a);
                    }
                }
            });
    return out;
}

export function levelScriptsNs(
    made: NodePass,
    thug1Anims: readonly string[],
    defined: ReadonlySet<number> = new Set(),
    ownParticleLoads: readonly string[] = [],
): string {
    // The load scripts THUG2's load_level runs when the level's .qb has them: the particle textures of the kept
    // particle objects, the peds' extra animations (the THUG1 level's load_level_anims list where THUG2 has them).
    const parts: string[] = [...[...made.ownGlobals].sort((a, b) => byCodePoint(a[0], b[0])).map(([, t]) => t)];
    // (round OWNPARTICLES: THUG1's own first - `ownParticleLoads`, thug1_particle_textures.ts loadLines -, then THUG2's of
    // the particle objects whose texture isn't THUG1's own)
    if (made.particleTextures.size || ownParticleLoads.length) {
        const loads = [...made.particleTextures]
            .sort(byCodePoint)
            .map((t) => `    LoadParticleTexture "particles\\\\${t}" \n`)
            .join("");
        parts.push(`script LoadAllParticleTextures {\n${ownParticleLoads.join("")}${loads}}\n`);
    }
    // (the models' gap scripts the level doesn't define: empty - their THUG1 ones are goal scripts)
    for (const [value, text] of [...made.modelRefs].sort((a, b) => a[0] - b[0])) {
        if (!defined.has(value)) parts.push(`script ${text} {\n}\n`);
    }
    // (THUG1's own people: their base sets and THUG1 sets - thug1_peds.ts; THUG1's women also get THUG2's Ped_Female
    // set, which an animation looked up without their ReferenceChecksum would find)
    const own: string[] = [];
    const peds = made.port.peds;
    if (peds !== null) {
        for (const female of [false, true]) {
            if (!made.ownSexes.has(female)) continue;
            parts.push(peds.baseScript(female, made.ownMore, made.ownSkaters.has(female)));
            own.push((female ? pedRigs.THUG1_FEMALE : pedRigs.THUG1_MALE).anims);
            if (female) own.push(pedRigs.FEMALE.anims);
        }
        for (const [name, text] of [...made.ownExtras].sort((a, b) => byCodePoint(a[0], b[0]))) {
            parts.push(text);
            own.push(name);
        }
    }
    // (round THUG1ALL: THUG1's animals' sets - thug1_animals.ts)
    for (const [name, text] of [...made.animalSets].sort((a, b) => byCodePoint(a[0], b[0]))) {
        parts.push(text);
        own.push(name);
    }
    const anims = [...new Set([...made.extraAnims, ...thug1Anims, ...own])].sort(byCodePoint);
    // (round THUG1ALL: the skeletons THUG2 doesn't load that the level's objects are on - THUG1's own, Thug1Skeletons -
    // loaded first)
    if (made.skeletons.size) {
        parts.push(`script ${SKELETON_LOADS} {\n${Thug1Skeletons.loads(made.skeletons).join("\n")}\n}\n`);
        anims.unshift(SKELETON_LOADS);
    }
    if (anims.length) parts.push(`script load_level_anims {\n${anims.map((a) => `    ${a} \n`).join("")}}\n`);
    return parts.join("");
}

// (round TWIN7) The scripts of `level` a name built at run time is: each FormatText ChecksumName= format text in any of
// `sources`' scripts (THUG1's shared files' and the level's) with its %-fields the level's prefix - the level structure's
// level= (NJ), what GoalManager_GetLevelPrefix gives: car_begin_driving_run's "%l_KillVehicles" with
// l=<level_prefix> is New Jersey's NJ_KillVehicles. A field another value fills (a theme's, a counter's) builds names
// that aren't the level's.
export function builtNameRoots(
    sources: readonly scriptPort.Source[],
    level: readonly scriptPort.Source[],
    prefix: string,
): number[] {
    const built = new Set<number>();
    for (const s of sources)
        for (const body of s.scripts.values())
            for (const f of bodyRefs(body, s.names).built)
                if (/%[A-Za-z0-9]/.test(f)) built.add(checksum(f.replace(/%[A-Za-z0-9]/g, prefix)));
    const out: number[] = [];
    for (const s of level) for (const k of s.scripts.keys()) if (built.has(k) && !out.includes(k)) out.push(k);
    return out;
}
