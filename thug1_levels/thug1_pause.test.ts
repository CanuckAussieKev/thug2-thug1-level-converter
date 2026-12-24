import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import * as pause from "./thug1_pause.ts";

// (a script's tokens from words: `name`, `=`, "string", `if` / `else` / `endif`, `!`, `return`, `;` a line end)
const NAMES = new Map<number, string>();
function toks(text: string): scriptPort.Tok[] {
    const out: scriptPort.Tok[] = [];
    const t = (k: number, p: Buffer = Buffer.alloc(0)): scriptPort.Tok => new scriptPort.Tok(k, p, out.length);
    const words: Record<string, number> = { ";": 0x01, "=": 0x07, if: 0x25, else: 0x26, endif: 0x28, "!": 0x39 };
    words.return = 0x29;
    for (const word of text.match(/"[^"]*"|\S+/g) ?? []) {
        if (word in words) out.push(t(words[word]!));
        else if (word.startsWith('"')) out.push(t(0x1b, Buffer.from(`${word.slice(1, -1)}\0`, "latin1")));
        else {
            NAMES.set(checksum(word), word);
            out.push(scriptPort.nameTok(checksum(word), out.length));
        }
    }
    return out;
}
const source = (label: string, scripts: Record<string, string>, globals: [string, QbValue][] = []): scriptPort.Source =>
    Object.assign(Object.create(scriptPort.Source.prototype) as scriptPort.Source, {
        label,
        names: NAMES,
        scripts: new Map(Object.entries(scripts).map(([k, v]) => [checksum(k), toks(v)])),
        globals: new Map(globals.map(([k, v]) => [checksum(k), v])),
    });
const item = (id: string): string => `make_sprite_menu_item text = "x" id = ${id} ; make_text_sprite texture = PA_x ; `;
const nameText = (n: number): string => NAMES.get(n) ?? `#${n}`;
const mode = new Struct(
    ["is_career", "is_singlesession", "is_goal_attack"]
        .map((f): [Name, QbValue] => [new Name(checksum(f)), 0])
        .concat([[new Name(checksum("is_freeskate")), 1]]),
);

const expr = (global: string, value: number): scriptPort.Tok[] => {
    const p = Buffer.alloc(4);
    p.writeInt32LE(value);
    return [
        new scriptPort.Tok(0x25, Buffer.alloc(0), 0),
        new scriptPort.Tok(0x0e, Buffer.alloc(0), 0),
        scriptPort.nameTok(checksum(global), 0),
        new scriptPort.Tok(0x07, Buffer.alloc(0), 0),
        new scriptPort.Tok(0x17, p, 0),
        new scriptPort.Tok(0x0f, Buffer.alloc(0), 0),
        new scriptPort.Tok(0x01, Buffer.alloc(0), 0),
    ];
};

// (THUG1's gamemenu.qb create_pause_menu, cut down to its shape: its Create-a-Trick preview's return first)
const GAMEMENU = source("gamemenu.qb", {});
GAMEMENU.scripts.set(checksum("create_pause_menu"), [
    ...toks("if InNetGame ; else ; if InSplitScreenGame ; create_mp_pause_menu ; return ; endif ; endif ;"),
    ...expr("in_cat_preview_mode", 1),
    ...toks(
        "create_CAT_pause_menu ; return ; endif ; if ! GotParam no_exit ; " +
            item("menu_continue") +
            "endif ; if GameModeEquals is_career ; " +
            item("menu_chapters") +
            "endif ; if ! InNetGame ; " +
            item("menu_level_select") +
            "endif ; if ! InNetGame ; " +
            item("menu_cas") +
            "endif ; " +
            item("menu_options") +
            "if InNetGame ; else ; if ! GameModeEquals is_creategoals ; " +
            item("menu_save_game") +
            "endif ; " +
            item("menu_skip_to_gap") +
            "if ! CD ; " +
            item("menu_skip_to_restart") +
            "endif ; endif ; if ! CD ; " +
            item("debug_menu") +
            item("test_menu") +
            "endif ; if InNetGame ; else ; if CustomParkMode testing ; " +
            item("menu_back_to_editor") +
            "else ; " +
            item("menu_skateshop") +
            "endif ; endif ;",
    ),
]);
const STARTUP = source("startup.qb", {}, [
    ["in_cat_preview_mode", 0],
    ["mode_freeskate", mode],
]);

test("THUG1's free-skate pause list: its items in its order, Edit Skater/Tricks as YOUR OPTIONS, the rest named (round FSPAUSE)", () => {
    const got = pause.levelPause([GAMEMENU, STARTUP], "nj", nameText)!;
    assert.deepEqual(
        got.entries.map((e) => ("shared" in e ? e.shared : "own")),
        ["continue", "change_level", "your_options", "options", "view_gaps", "tools", "leave_game"],
    );
    assert.deepEqual(got.unmapped, ["menu_save_game", "menu_skip_to_restart", "debug_menu", "test_menu"]);
    assert.match(
        pause.levelPauseNs(got, nameText),
        /^script ported_level_pause_list \{\n {4}return items=\[ported_pause_continue /,
    );
});
