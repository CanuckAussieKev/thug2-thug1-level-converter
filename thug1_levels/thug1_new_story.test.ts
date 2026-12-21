// Tests of thug1_new_story.ts (round T1CUT2): THUG1's new story's start from its scripts' shapes.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, Source, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { cinematicSource, newStoryOf } from "./thug1_new_story.ts";

const n = (text: string): Tok => nameTok(checksum(text), 0);
const t = (type: number): Tok => new Tok(type, Buffer.alloc(0), 0);
const int = (v: number): Tok => {
    const p = Buffer.alloc(4);
    p.writeInt32LE(v);
    return new Tok(0x17, p, 0);
};
const EQ = t(0x07);
const EOL = t(0x01);
const IF = t(0x25);
const ELSE = t(0x26);
const ENDIF = t(0x28);
const RETURN = t(0x29);
const test1 = (g: string): Tok[] => [IF, t(0x0e), n(g), EQ, int(1), t(0x0f), EOL];

function source(label: string, scripts: Record<string, Tok[]>): Source {
    const s = new Source(Buffer.from([0]), label, true);
    for (const [k, v] of Object.entries(scripts)) {
        s.scripts.set(checksum(k), v);
        s.names.set(checksum(k), k);
    }
    return s;
}

const SHARED = [
    source("skateshop.qb", {
        set_career_difficulty: [
            EOL,
            n("career_options_menu_exit"),
            t(0x03),
            n("new_menu_script"),
            EQ,
            n("story_options_change_level"),
            n("level"),
            EQ,
            n("load_cas"),
            t(0x04),
            EOL,
        ],
    }),
    source("gameflow.qb", {
        StandardGameFlowBody: [
            EOL,
            ...[IF, n("LevelIs"), n("load_cas"), EOL],
            ...test1("seq"),
            ...[n("play_first_cutscene"), EOL, RETURN, EOL, ENDIF, EOL],
            ...[ENDIF, EOL],
            ...[IF, n("LevelIs"), n("load_nj"), EOL],
            ...test1("seq"),
            ...[n("change"), n("seq"), EQ, int(0), EOL, n("PlayCutscene"), EOL, RETURN, EOL, ENDIF, EOL],
            ...[ELSE, EOL, n("other"), EOL, ENDIF, EOL],
            ...[IF, n("LevelIs"), n("load_ny"), EOL, n("not_a_cinematic"), EOL, ENDIF, EOL],
        ],
    }),
];
const CAS = source("level", {
    create_pre_cas_menu: [
        EOL,
        ...test1("seq"),
        ...[n("item"), n("new_menu_script"), EQ, n("show_intro_2"), EOL],
        ...[ELSE, EOL, n("item"), n("pad_choose_script"), EQ, n("exit_cas"), EOL, ENDIF, EOL],
        ...[n("spawnscript"), n("set_cas_cam"), n("params"), EQ, t(0x03), t(0x04), EOL],
    ],
});
const NAMES = new Map([...["load_cas", "load_nj", "seq"].map((s) => [checksum(s), s] as const)]);

test("newStoryOf: the start level, the sequence's global, a cinematic per level's branch, the script after the CAS", () => {
    const story = newStoryOf(SHARED, CAS, NAMES);
    assert.ok(story !== null);
    assert.equal(story.start, checksum("load_cas"));
    assert.equal(story.global, checksum("seq"));
    assert.equal(story.afterCas, checksum("show_intro_2"));
    assert.deepEqual(
        story.cinematics.map((c) => [c.load, c.script]),
        [
            [checksum("load_cas"), "thug1_new_story_load_cas"],
            [checksum("load_nj"), "thug1_new_story_load_nj"],
        ],
    );
    // (the branch with its test, the return that ended the game flow dropped; the level's else not in it)
    const nj = story.cinematics[1]!.body;
    assert.equal(nj.filter((x) => x.t === 0x29).length, 0);
    assert.equal(nj.filter((x) => x.t === 0x25).length, 1);
    assert.ok(!nj.some((x) => x.name() === checksum("other")));
    assert.ok(nj.some((x) => x.name() === checksum("PlayCutscene")));
    // (round T1BEDROOM: what the create options menu spawns - set_cas_cam, the room's camera and the posed skater)
    assert.deepEqual(story.casSpawns, [checksum("set_cas_cam")]);
    // (round T1PAUSE: the Done outside the sequence - the menu opened by the CAS room's startup, from the pause menu)
    assert.equal(story.casExit, checksum("exit_cas"));
    assert.equal(newStoryOf(SHARED, null, NAMES)?.casExit, null);
    // (no CAS script: no script after it, nothing spawned)
    assert.equal(newStoryOf(SHARED, null, NAMES)?.afterCas, null);
    assert.deepEqual(newStoryOf(SHARED, null, NAMES)?.casSpawns, []);
    // (no start in set_career_difficulty: no new story)
    assert.equal(newStoryOf([SHARED[1]!], CAS, NAMES), null);
});

test("cinematicSource: the cinematics as a script file of their own, named", () => {
    const story = newStoryOf(SHARED, CAS, NAMES)!;
    const names = new Map<number, string>();
    const s = cinematicSource(story, names);
    assert.equal(s.scripts.size, 2);
    assert.equal(names.get(checksum("thug1_new_story_load_nj")), "thug1_new_story_load_nj");
});
