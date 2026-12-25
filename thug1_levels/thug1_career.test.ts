// NOT ORIGINAL - thug1_career.ts (round THUG1CAREER): the story career's renames, goal ids, story tables and careers
// JSON, on token streams and tables shaped as THUG1's (scripts\game\goal_utilities.qb AddGoal_Collect / AddGoal_Gaps,
// levels\nj\nj_scripts.qb NJ_Goals, scripts\game\menu\chapter_info.qb CHAPTER_GOALS ...).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import {
    ANY_OBJECT,
    nameTok,
    OBJECT,
    PED,
    SAFE_COMPONENTS,
    Tok,
} from "thug2-level-converter-core/level_port/script_port.ts";
import {
    anyObjectComponents,
    CAREER_FILE,
    CAREER_KEPT_IN,
    CAREER_UNBROUGHT_FILES,
    type CareerLevel,
    careerBrings,
    careerJson,
    careerKeeps,
    difficultyOf,
    freeSkateCutsDown,
    freeSkateLeavesOut,
    freeSkateRewritesPeds,
    goalIds,
    goalTypeOf,
    levelSelect,
    onlyItsKill,
    renamedAt,
    renamedValue,
    STORY_EDITS,
    storyOf,
    storyOrder,
    thug2Resolved,
    valueScripts,
} from "./thug1_career.ts";
import { CAREER_ID as PORT_CAREER_ID, STORY_READS } from "./thug1_port.ts";

const n = (text: string): Tok => nameTok(checksum(text), 0);
const t = (type: number): Tok => new Tok(type, Buffer.alloc(0), 0);
const int = (v: number): Tok => {
    const p = Buffer.alloc(4);
    p.writeInt32LE(v);
    return new Tok(0x17, p, 0);
};
const str = (s: string): Tok => new Tok(0x1b, Buffer.from(`${s}\0`, "latin1"), 0);
const EQ = t(0x07);
const EOL = t(0x01);
const OPEN = t(0x03);
const CLOSE = t(0x04);
const ARG = t(0x2d);

test("CAREER_FILE: THUG1's story files, not its goal editor or game flow", () => {
    for (const f of ["goal_utilities.qb", "goal_gaps.qb", "chapter_info.qb", "select_sponsor.qb", "minigame_horse.qb"])
        assert.ok(CAREER_FILE.test(f), f);
    for (const f of ["gameflow.qb", "levels.qb", "skater_profile.qb", "nj_scripts.qb"])
        assert.ok(!CAREER_FILE.test(f), f);
});

test("renames: a script / global named, not a parameter's key nor a parameter; `change` renames its global", () => {
    const map = new Map([[checksum("goal_init"), checksum("thug1_goal_init")]]);
    // goal_init <goal_id>          (a call: renamed)
    assert.equal(renamedAt([n("goal_init"), EOL], 0, map), checksum("thug1_goal_init"));
    // init=goal_init               (a parameter's key: kept... the value after = is renamed)
    const body = [n("goal_init"), EQ, n("goal_init")];
    assert.equal(renamedAt(body, 0, map), null);
    assert.equal(renamedAt(body, 2, map), checksum("thug1_goal_init"));
    // <goal_init>                  (a parameter: kept)
    assert.equal(renamedAt([ARG, n("goal_init")], 1, map), null);
    // change goal_init = 1         (the global it writes: renamed)
    assert.equal(renamedAt([n("change"), n("goal_init"), EQ, int(1)], 1, map), checksum("thug1_goal_init"));
    // globals' values (a goal's parameters naming its scripts)
    const params = new Struct([[new Name(checksum("init")), new Name(checksum("goal_init"))]]);
    const renamed = renamedValue([params], map) as Struct[];
    assert.equal((renamed[0]!.get("init") as Name).value, checksum("thug1_goal_init"));
});

// (round T1BRING) THUG1's level flags are the career's (THUG2's own index its career's level table, which a ported level hasn't),
// both spellings of the unset; the time-of-day lights' modulation factors stay with the rest of THUG1's level lights
test("level flags: SetFlag / UnsetFlag / GetFlag are the career's, not left out", () => {
    assert.equal(STORY_EDITS.get(checksum("SetFlag")), "PortedCareer_SetLevelFlag");
    assert.equal(STORY_EDITS.get(checksum("UnsetFlag")), "PortedCareer_UnSetLevelFlag");
    assert.equal(STORY_EDITS.get(checksum("UnSetFlag")), "PortedCareer_UnSetLevelFlag");
    assert.equal(STORY_EDITS.get(checksum("GetFlag")), "PortedCareer_GetLevelFlag");
    assert.equal(careerKeeps(checksum("SetFlag"), "SetFlag"), true);
    assert.ok(CAREER_KEPT_IN.includes("SetDynamicLightModulationFactor"));
});

test("STORY_EDITS: THUG1's global flags and cash as the framework's", () => {
    assert.equal(STORY_EDITS.get(checksum("SetGlobalFlag")), "PortedCareer_SetFlag");
    assert.equal(STORY_EDITS.get(checksum("GoalManager_SpendCash")), "PortedCareer_SpendCash");
    // (round T1STORY: THUG1's chapter / stage commands the story engine's; its difficulty / sponsor / team THUG2's)
    assert.equal(STORY_EDITS.get(checksum("GoalManager_AdvanceStage")), "PortedCareer_AdvanceStage");
    assert.equal(STORY_EDITS.get(checksum("GoalManager_GetCurrentChapterAndStage")), "PortedCareer_GetChapterAndStage");
    assert.equal(STORY_EDITS.has(checksum("GoalManager_SetDifficultyLevel")), false);
});

test("difficultyOf: skateshop.qb's difficulty rows and TOO EASY's flags (outside the switch and the career's case)", () => {
    const sq = (s: string): Tok => new Tok(0x1c, Buffer.from(`${s}\0`, "latin1"), 0);
    const row = (text: string, dif: number, description: string): Tok[] => [
        n("make_main_menu_item"),
        OPEN,
        n("text"),
        EQ,
        sq(text),
        n("pad_choose_params"),
        EQ,
        OPEN,
        n("new_menu_script"),
        EQ,
        n("set_career_difficulty"),
        n("dif"),
        EQ,
        int(dif),
        CLOSE,
        CLOSE,
        EOL,
        n("SetScreenElementProps"),
        OPEN,
        n("params"),
        EQ,
        OPEN,
        n("description"),
        EQ,
        str(description),
        CLOSE,
        CLOSE,
        EOL,
    ];
    const flag = (name: string): Tok[] => [n("SetGlobalFlag"), n("flag"), EQ, n(name), EOL];
    const source = {
        names: new Map(["TOO_EASY", "TOO_EASY_STORY", "TOO_EASY_CAG"].map((f) => [checksum(f), f])),
        scripts: new Map([
            [checksum("create_career_difficulty_menu"), [...row("Too Easy", -1, "Easy"), ...row("Normal", 1, "Hard")]],
            [
                checksum("set_career_difficulty"),
                [
                    t(0x25),
                    ...flag("TOO_EASY"),
                    t(0x3c),
                    n("GameMode"),
                    EOL,
                    t(0x3e),
                    n("career"),
                    EOL,
                    ...flag("TOO_EASY_STORY"),
                    t(0x3e),
                    n("creategoals"),
                    EOL,
                    ...flag("TOO_EASY_CAG"),
                    t(0x3d),
                    EOL,
                    t(0x26),
                    ...flag("NOT_THIS"),
                    t(0x28),
                ],
            ],
        ]),
    } as unknown as Parameters<typeof difficultyOf>[0];
    assert.deepEqual(difficultyOf(source), {
        rows: [
            { text: "Too Easy", dif: -1, description: "Easy" },
            { text: "Normal", dif: 1, description: "Hard" },
        ],
        too_easy_flags: ["TOO_EASY", "TOO_EASY_STORY"],
        source: "scripts/game/menu/skateshop.qb create_career_difficulty_menu",
    });
});

test("goal types and ids: the template's goal_type, a version added from the call", () => {
    // AddGoal_Collect: FormatText TextName=goal_type "Collect%v" v=<version> ... GoalManager_CreateGoalName goal_type=<goal_type>
    const collect = [
        n("FormatText"),
        n("TextName"),
        EQ,
        n("goal_type"),
        str("Collect%v"),
        EOL,
        ARG,
        n("goal_type"),
        EQ,
        str("Collect"),
        EOL,
        n("GoalManager_CreateGoalName"),
        n("goal_type"),
        EQ,
        ARG,
        n("goal_type"),
        EOL,
    ];
    assert.deepEqual(goalTypeOf(collect), ["Collect", true]);
    const gaps = [n("GoalManager_CreateGoalName"), n("goal_type"), EQ, str("Gaps"), EOL];
    assert.deepEqual(goalTypeOf(gaps), ["Gaps", false]);
    assert.equal(goalTypeOf([n("foo"), EOL]), null);
    const templates = new Map<number, [string, boolean]>([
        [checksum("AddGoal_Collect"), ["Collect", true]],
        [checksum("AddGoal_Gaps"), ["Gaps", false]],
    ]);
    // NJ_Goals: AddGoal_Collect {Version=5 ...}, AddGoal_Collect (no version), NJ_More_Goals -> AddGoal_Gaps
    const goals = [
        n("AddGoal_Collect"),
        OPEN,
        n("Version"),
        EQ,
        int(5),
        CLOSE,
        EOL,
        n("AddGoal_Collect"),
        OPEN,
        CLOSE,
        EOL,
        n("NJ_More_Goals"),
        EOL,
    ];
    const level = new Map([
        [checksum("NJ_Goals"), goals],
        [checksum("NJ_More_Goals"), [n("AddGoal_Gaps"), OPEN, CLOSE, EOL]],
    ]);
    assert.deepEqual(goalIds(checksum("NJ_Goals"), level, templates, "nj"), [
        "nj_goal_collect5",
        "nj_goal_collect",
        "nj_goal_gaps",
    ]);
});

const names = new Map<number, string>(
    ["load_nj", "load_ny", "sponsor", "set_tod_day", "NJ_StageSwitch_1"].map((s) => [checksum(s), s]),
);
const N = (s: string): Name => new Name(checksum(s));
const S = (entries: [string | null, unknown][]): Struct =>
    new Struct(entries.map(([k, v]) => [k === null ? null : N(k), v as never]));

function storyGlobals(): Map<number, unknown> {
    return new Map<number, unknown>([
        [
            checksum("CHAPTER_GOALS"),
            [
                [
                    [
                        S([
                            ["text", "Beat it"],
                            ["goal_id", N("nj_goal_collect")],
                        ]),
                        S([
                            ["text", "Go"],
                            [null, N("final")],
                        ]),
                    ],
                ],
                [[S([["text", "Pick"]])]],
                [
                    [
                        S([
                            ["text", "NY"],
                            ["goal_id", N("ny_goal_gaps")],
                        ]),
                    ],
                ],
            ],
        ],
        [checksum("CHAPTER_NUM_GOALS_TO_COMPLETE"), [[2], [1], [1]]],
        [checksum("CHAPTER_COMPLETION_SCRIPTS"), [[S([["script_name", N("NJ_StageSwitch_1")]])], [0], [0]]],
        [checksum("STAGE_TOD_SETTINGS"), [[N("set_tod_day")], [0], [0]]],
        [
            checksum("CHAPTER_LEVELS"),
            [
                S([
                    ["text", "NEW JERSEY"],
                    ["checksum", N("load_nj")],
                    ["num", 1],
                ]),
                S([
                    ["text", "SPONSOR PICK"],
                    ["checksum", N("sponsor")],
                    ["num", 0],
                ]),
                S([
                    ["text", "MANHATTAN"],
                    ["checksum", N("load_ny")],
                    ["num", 2],
                ]),
            ],
        ],
        [checksum("CHAPTER_TITLES"), ["CHAPTER 1", "CHAPTER 2", "CHAPTER 3"]],
        [checksum("CHAPTER_DESCRIPTIONS"), ["one", "two", "three"]],
        [checksum("CHAPTER_STATUS"), [1, 0, 0]],
        [
            checksum("LEVEL_CHAPTER_MAP"),
            S([
                ["load_nj", 0],
                ["load_ny", 2],
            ]),
        ],
        [checksum("total_num_goals"), 3],
    ]);
}

test("storyOf / storyOrder: chapter_info's tables as the career's story", () => {
    const globals = storyGlobals() as Map<number, never>;
    const levelOf = new Map([
        [checksum("load_nj"), "nj"],
        [checksum("load_ny"), "ny"],
    ]);
    const map = new Map([[checksum("NJ_StageSwitch_1"), checksum("thug1_NJ_StageSwitch_1")]]);
    const all = new Map([...names, [checksum("thug1_NJ_StageSwitch_1"), "thug1_NJ_StageSwitch_1"]]);
    const story = storyOf(globals, all, levelOf, map);
    assert.equal(story.chapters.length, 3);
    const first = story.chapters[0]!;
    assert.equal(first.level, "nj");
    assert.equal(first.open, true);
    assert.equal(first.stages[0]!.needed, 2);
    assert.equal(first.stages[0]!.tod, "set_tod_day");
    assert.equal(first.stages[0]!.completion_script, "thug1_NJ_StageSwitch_1");
    assert.deepEqual(first.stages[0]!.goals[1], { text: "Go", final: true });
    assert.equal(story.chapters[1]!.level, null); // (SPONSOR PICK: no level)
    assert.deepEqual(story.level_chapter, { nj: 0, ny: 2 });
    assert.deepEqual(story.menu, { script: "thug1_create_chapter_menu", chapter: "thug1_current_chapter" }); // (round T1STORY)
    assert.equal(story.total_goals, 3);
    assert.equal(story.tables.CHAPTER_GOALS, "thug1_CHAPTER_GOALS");
    // the levels in the story's order, at their first chapter
    assert.deepEqual(storyOrder(globals, levelOf), [
        [checksum("load_nj"), 0],
        [checksum("load_ny"), 2],
    ]);
});

test("careerJson: flow story, the levels by their chapters, the left-out counted with their round", () => {
    const globals = storyGlobals() as Map<number, never>;
    const levelOf = new Map([[checksum("load_nj"), "nj"]]);
    const story = storyOf(globals, names, levelOf, new Map());
    const result = {
        goalsScript: "nj_career_goals",
        nodesName: "nj_career_nodes",
        goals: ["nj_goal_collect"],
        leftOut: new Map([["PlayMovie_ChapterMovie", 4]]),
        storyCalls: new Map([["GoalManager_AdvanceStage", 2]]),
    } as unknown as CareerLevel;
    const json = careerJson(
        [
            [checksum("load_nj"), 0],
            [checksum("load_ny"), 2],
        ],
        [{ code: "NJ", name: "nj", thug1Load: checksum("load_nj"), load: "Load_nj", title: "New Jersey", result }],
        story,
    );
    assert.equal(json.flow, "story");
    assert.equal(json.script_prefix, "thug1_");
    const levels = json.levels as Record<string, unknown>[];
    assert.equal(levels.length, 1);
    assert.deepEqual(levels[0]!.unlock, { kind: "story", chapter: 0, open: true });
    assert.equal(levels[0]!.career_qb, "levels\\nj\\nj_career.qb");
    const leftOut = json.left_out as { what: string; reason: string }[];
    // (Manhattan not converted; the cutscenes)
    assert.ok(leftOut.some((l) => l.what.includes("chapter 3") && l.what.includes("MANHATTAN")));
    // (round T1STORY: the story commands are the career's now - none left out)
    assert.ok(!leftOut.some((l) => l.what.startsWith("GoalManager_AdvanceStage")));
    assert.ok(leftOut.some((l) => l.what === "PlayMovie_ChapterMovie (4 statements)" && l.reason.includes("T1CUT")));
});

test("levelSelect: the level select's names and flags, not its devkit levels; flag levels after the story's", () => {
    const list = [
        S([
            ["text", "Tampa"],
            ["level", N("load_fl")],
            ["flag", N("LEVEL_UNLOCKED_FL")],
        ]),
        S([
            ["text", "Hotter Than Hell"],
            ["level", N("load_se")],
            ["flag", N("LEVEL_UNLOCKED_SE")],
        ]),
        S([
            ["text", "TestLevel"],
            ["level", N("load_TestLevel")],
            ["flag", N("LEVEL_UNLOCKED_NJ")],
            [null, N("DEVKIT_ONLY")],
        ]),
    ];
    const flags = new Map(["LEVEL_UNLOCKED_FL", "LEVEL_UNLOCKED_SE"].map((f) => [checksum(f), f]));
    const select = levelSelect(new Map([[checksum("level_select_menu_level_info"), list as never]]), flags);
    assert.deepEqual(
        select.map((l) => [l.text, l.flag]),
        [
            ["Tampa", "LEVEL_UNLOCKED_FL"],
            ["Hotter Than Hell", "LEVEL_UNLOCKED_SE"],
        ],
    );
    const story = storyOf(
        storyGlobals() as Map<number, never>,
        names,
        new Map([[checksum("load_nj"), "nj"]]),
        new Map(),
    );
    const result = {
        goalsScript: "hh_career_goals",
        nodesName: "hh_career_nodes",
        goals: [],
        leftOut: new Map(),
        storyCalls: new Map(),
    };
    const json = careerJson(
        [],
        [
            {
                code: "SE",
                name: "hh",
                thug1Load: checksum("load_se"),
                load: "Load_hh",
                title: "Hotter Than Hell",
                result: result as never,
            },
        ],
        story,
        [],
        select.slice(1),
    );
    const levels = json.levels as Record<string, unknown>[];
    assert.deepEqual(levels[0]!.unlock, { kind: "story", flag: "LEVEL_UNLOCKED_SE", open: false });
    assert.equal(levels[0]!.title, "Hotter Than Hell");
});

// (round T1STORY) THUG1's names that resolve to THUG2's, over the levels: each once, with the levels that reach it
test("thug2Resolved: the names over every level", () => {
    const level = (name: string, resolved: [string, "script" | "global"][]) => ({
        code: name.toUpperCase(),
        name,
        thug1Load: 0,
        load: `Load_${name}`,
        title: name,
        result: { thug2Resolved: new Map(resolved) } as unknown as CareerLevel,
    });
    const out = thug2Resolved([
        level("nj", [
            ["goal_start", "script"],
            ["SKATER_GOAL", "global"],
        ]),
        level("ny", [["goal_start", "script"]]),
    ]);
    assert.equal(out.count, 2);
    assert.deepEqual(out.names, [
        { name: "goal_start", kind: "script", levels: ["nj", "ny"] },
        { name: "SKATER_GOAL", kind: "global", levels: ["nj"] },
    ]);
});

// (round T1GOALSCRIPTS) the source scripts a brought script passes as argument values: a goal's callbacks in its
// AddGoal call - not a parameter reference, an animation key's value, a script already brought or one not the sources'
test("valueScripts: the scripts passed as argument values, to bring", () => {
    const bytes: number[] = [];
    const name = (text: string): void => {
        const p = Buffer.alloc(4);
        p.writeUInt32LE(checksum(text));
        bytes.push(0x16, ...p);
    };
    // AddGoal_Collect { goal_intro_script=NJ_Intro scr=NJ_GotDeck Anim=NJ_Clip id=<NJ_Param> done=NJ_Brought x=THUG2_Only }
    name("AddGoal_Collect");
    bytes.push(0x03);
    for (const [k, v] of [
        ["goal_intro_script", "NJ_Intro"],
        ["Anim", "NJ_Clip"],
        ["done", "NJ_Brought"],
        ["x", "THUG2_Only"],
    ]) {
        name(k!);
        bytes.push(0x07);
        name(v!);
    }
    name("id");
    bytes.push(0x07, 0x2d);
    name("NJ_Param");
    bytes.push(0x04, 0x01);
    const sources = new Set(["NJ_Intro", "NJ_Clip", "NJ_Param", "NJ_Brought", "AddGoal_Collect"].map(checksum));
    const fake = {
        contexts: new Map([checksum("NJ_Brought"), checksum("AddGoal_Collect")].map((s) => [s, new Set()])),
        where: new Map([...sources].map((s) => [s, null])),
        canBring: (s: number) => sources.has(s),
        animationKeys: () => new Set([checksum("Anim")]),
    };
    const found = valueScripts(new Map([[1, Buffer.from(bytes)]]), fake);
    assert.deepEqual([...found], [checksum("NJ_Intro")]);
});

test("valueScripts: the free-skate level's scripts the career reaches, read the same way", () => {
    const tok = (text: string): number[] => {
        const p = Buffer.alloc(4);
        p.writeUInt32LE(checksum(text));
        return [0x16, ...p];
    };
    // career: SD_Goals_Wrapper (a call of the level's script) / level: SD_Goals_Wrapper { AddGoal_Gaps x=SD_Start }
    const career = Buffer.from([...tok("SD_Goals_Wrapper"), 0x01]);
    const wrapper = Buffer.from([
        0x23,
        ...tok("SD_Goals_Wrapper"),
        ...tok("AddGoal_Gaps"),
        ...tok("x"),
        0x07,
        ...tok("SD_Start"),
        0x24,
        0x01,
    ]);
    const sources = new Set(["SD_Start"].map(checksum));
    const fake = {
        contexts: new Map(),
        where: new Map([...sources].map((s) => [s, null])),
        canBring: (s: number) => sources.has(s),
        animationKeys: () => new Set<number>(),
    };
    const level = new Map([[checksum("SD_Goals_Wrapper"), wrapper]]);
    assert.deepEqual([...valueScripts(new Map([[1, career]]), fake, level)], [checksum("SD_Start")]);
    assert.deepEqual([...valueScripts(new Map([[1, career]]), fake)], []);
});

test("anyObjectComponents: an object named by a parameter has what any of the level's objects has", () => {
    const any = anyObjectComponents([OBJECT, PED]);
    assert.ok(any.has("objectproximity")); // (set_goal_collect_exception's Obj_SetInnerRadius)
    for (const w of SAFE_COMPONENTS[ANY_OBJECT]) assert.ok(any.has(w));
    for (const w of SAFE_COMPONENTS[PED]) assert.ok(any.has(w));
    assert.deepEqual([...anyObjectComponents([])], [...SAFE_COMPONENTS[ANY_OBJECT]]);
});

test("freeSkateCutsDown: a level script free skate cuts statements from that the career keeps (round T1NJGOALS)", () => {
    const names = new Map(
        [
            "GoalManager_GetCurrentChapterAndStage",
            "GoalManager_GoalIsActive",
            "GoalManager_GoalFlagSet",
            "IsAlive",
            "Kill",
            "Create_Panel_Block",
            "Name",
        ].map((s) => [checksum(s), s] as [number, string]),
    );
    // (round TWIN6: free skate keeps THUG1's chapter reads - thug1_port.ts STORY_READS - so New Jersey's
    // NJ_VallelyChecker isn't cut down for it)
    // (still a GoalManager_ name - the prefix's - but kept as the career framework's command)
    assert.equal(freeSkateLeavesOut("GoalManager_GetCurrentChapterAndStage"), true);
    assert.equal(freeSkateCutsDown([n("GoalManager_GetCurrentChapterAndStage"), t(0x01)], names), false);
    // (round DROPROWS: free skate keeps THUG2's named-goal tests - thug1_port.ts KEPT_IN - GoalFlagSet it still cuts)
    assert.equal(freeSkateCutsDown([n("GoalManager_GoalIsActive"), t(0x01)], names), false);
    assert.equal(freeSkateCutsDown([n("GoalManager_GoalFlagSet"), t(0x01)], names), true);
    assert.equal(freeSkateCutsDown([n("Create_Panel_Block"), t(0x01)], names), true);
    // (a name as a parameter's key or an argument's value isn't a statement free skate cuts)
    assert.equal(
        freeSkateCutsDown([n("IsAlive"), n("Name"), t(0x07), n("GoalManager_GoalIsActive"), t(0x01)], names),
        false,
    );
    assert.equal(freeSkateCutsDown([n("GoalManager_GoalIsActive"), t(0x07), int(1), t(0x01)], names), false);
    // (what both keep)
    assert.equal(freeSkateCutsDown([n("Kill"), n("Name"), t(0x07), n("IsAlive"), t(0x01)], names), false);
});

test("freeSkateRewritesPeds: a Ped_InitAI naming a walking animation set is translated again by the career (round T1NJWALK)", () => {
    // (New Jersey's TRG_Ped_WalkingScript: `Ped_InitAI WalkAnims=Default_drunk_anim_assets Fall`)
    assert.equal(
        freeSkateRewritesPeds([n("Ped_InitAI"), n("WalkAnims"), EQ, n("Default_drunk_anim_assets"), n("Fall"), EOL]),
        true,
    );
    assert.equal(freeSkateRewritesPeds([n("Ped_InitAI"), n("Walking_Anims"), EQ, n("Ped_Drunk_Walk"), EOL]), true);
    // (no animation set, or the key outside a Ped_InitAI statement: free skate leaves it as it is)
    assert.equal(freeSkateRewritesPeds([n("Ped_InitAI"), n("Fall"), EOL]), false);
    assert.equal(
        freeSkateRewritesPeds([n("Ped_InitAI"), n("Stand"), EOL, n("SetTags"), n("WalkAnims"), EQ, n("x"), EOL]),
        false,
    );
    assert.equal(freeSkateRewritesPeds([n("Ped_InitAI"), n("WalkAnims"), EOL]), false);
});

// (round T1GAP6) The script files the career brings scripts from: THUG1's goal helpers (sk4_scripts.qb's SK5_WinCurrentGoal)
// are reached and brought; the skater's files are the skater layer's; the menu / theme / board shop files wait for the
// user's decision. (Round T1BRING: the time-of-day and level-light files are brought.)
test("the career brings the scripts it reaches from every qb.pre file but the skater's and the undecided ones", () => {
    assert.equal(careerBrings("sk4_scripts.qb"), true);
    assert.equal(careerBrings("goal_utilities.qb"), true);
    assert.equal(careerBrings("object.qb"), true);
    assert.equal(careerBrings("timeofday.qb"), true);
    assert.equal(careerBrings("levels.qb"), true);
    assert.equal(careerBrings("tricks.qb"), false);
    for (const label of CAREER_UNBROUGHT_FILES.keys()) assert.equal(careerBrings(label), false, label);
    assert.equal(careerBrings("level"), false);
});

// (round T1GAP6) a script run "by any object" may be run on a screen element: its UiWidget members (DoMorph - the style
// scripts of create_panel_block's messages) stay in it
test("a script run by any object keeps a screen element's members", () => {
    assert.ok(SAFE_COMPONENTS[ANY_OBJECT].has("object class 00649FF4"));
});

// (round REACH-T1SCRIPTS) a kill zone's trigger script that is its kill only (`SK3_KillSkater nodename=X`,
// `Skater:KillSkater Node=X`) - and one that does more (New Jersey's TRGP_TetrisRespawnerScript: `TetrisRespawn`)
test("onlyItsKill: one statement calling a kill command itself", () => {
    const n = (t: string): Tok => nameTok(checksum(t), 0);
    const t = (k: number): Tok => new Tok(k, Buffer.alloc(0), 0);
    const names = new Map<number, string>();
    assert.equal(onlyItsKill([n("SK3_KillSkater"), n("nodename"), t(0x07), n("TRG_R"), t(0x01)], names), true);
    assert.equal(
        onlyItsKill([t(0x01), n("Skater"), t(0x42), n("KillSkater"), n("Node"), t(0x07), n("X")], names),
        true,
    );
    assert.equal(onlyItsKill([n("TetrisRespawn"), t(0x01)], names), false);
    assert.equal(
        onlyItsKill([n("wait"), t(0x01), n("SK3_KillSkater"), n("nodename"), t(0x07), n("TRG_R")], names),
        false,
    );
});

test("free skate keeps THUG1's story reads as the career framework's command, the career named (round TWIN6, D-51)", () => {
    assert.equal(STORY_READS.get(checksum("GoalManager_GetCurrentChapterAndStage")), "PortedCareer_GetChapterAndStage");
    // (the career's own scripts get the same command through STORY_EDITS, without career=)
    assert.equal(STORY_EDITS.get(checksum("GoalManager_GetCurrentChapterAndStage")), "PortedCareer_GetChapterAndStage");
    assert.equal(PORT_CAREER_ID, "thug1");
});
