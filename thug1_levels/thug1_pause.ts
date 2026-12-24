// NOT ORIGINAL - THUG1's own pause menu in free skate (round FSPAUSE; core level_port/level_pause.ts).
//
// THUG1's pause menu is gamemenu.qb's create_pause_menu: `make_sprite_menu_item text="..." id=<item>
// pad_choose_script=<script>` (make_theme_menu_item for an item that can't be chosen) under tests of the game's state,
// each with its theme's picture (make_text_sprite texture=<..._icon>) and a helper description. In free skate (its game
// mode mode_freeskate: is_freeskate - not a career, a goal attack, a single session or Create-a-Goal; not a network or
// split-screen game; no park editor; no Create-a-Trick preview) it is Continue, Change level, Edit Skater/Tricks
// (edit_skater_options_menu: Edit / View Tricks, Create A Trick, Edit Appearance, Skateshop), Options, Save Game, View
// Gaps, Goto Restart, Debug Menu and Test Menu (only `if ! CD`), Quit (menu_confirm_quit).
// levelPause evaluates it for a level (core evaluateMenu, by these rules): the items every ported pause menu has by the
// pipeline's item (FREE_SKATE_SHARED - Edit Skater/Tricks is YOUR OPTIONS, THUG2's hub of the same screens: EDIT TRICKS,
// CREATE-A-TRICK, EDIT APPEARANCE), those the port has no system for in free skate not made and named in the convert
// report (FREE_SKATE_UNMAPPED), our own items (core OUR_ITEMS) before the way out. The ported level's list is drawn by
// the new front end (the pipeline's career_pause.ts) - THUG1's sprite menu never runs: the pause menu is THUG2's
// create_pause_menu (the pipeline's host entry), and with it THUG1's morphs of HUD elements THUG2 hasn't
// (cutscene_camera_hud_anchor...) and its theme pictures.

import * as levelPauseMenu from "thug2-level-converter-core/level_port/level_pause.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import type * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";

export const FREE_SKATE_PAUSE_SOURCE = "gamemenu.qb";
export const FREE_SKATE_PAUSE_SCRIPT = "create_pause_menu";
const c = checksum;
export const FREE_SKATE_SHARED: ReadonlyMap<number, string> = new Map([
    [c("menu_continue"), "continue"],
    [c("menu_level_select"), "change_level"],
    // (Edit Skater/Tricks: edit_skater_options_menu's screens are YOUR OPTIONS' - its place in the list kept)
    [c("menu_cas"), "your_options"],
    [c("menu_options"), "options"],
    [c("menu_skip_to_gap"), "view_gaps"],
    // (Quit: menu_confirm_quit's "Quit?" - Yes leaves the level for the game's front end, as THPS3's Quit: D-93)
    [c("menu_skateshop"), "leave_game"],
]);
export const FREE_SKATE_UNMAPPED: ReadonlyMap<number, string> = new Map([
    [
        c("menu_save_game"),
        "Save Game: there is no memory card; free skate has nothing of its own to save (as THPS3's, D-170)",
    ],
    [
        c("menu_skip_to_restart"),
        "Goto Restart: a development item (only `if ! CD`) with no new front end screen - under debug_mode the tools' DEBUG OPTIONS",
    ],
    [c("debug_menu"), "Debug Menu: only `if ! CD` - under debug_mode the tools' DEBUG OPTIONS, the same CD test"],
    [
        c("test_menu"),
        "Test Menu: a development item (only `if ! CD`) with no new front end screen - under debug_mode the tools' DEBUG OPTIONS",
    ],
]);
// The tests decided for free skate. GotParam: free skate's pause is opened by its Start (handle_start_pressed, no
// parameters - no_exit is an end of a run's, no_sound a menu's way back); CustomParkMode: a ported level is no park.
export const FREE_SKATE_DECIDED: ReadonlyMap<number, boolean> = new Map([
    [c("InNetGame"), false],
    [c("InSplitScreenGame"), false],
    [c("CustomParkMode"), false],
    [c("GotParam"), false],
    [c("IsObserving"), false],
]);
// The menu as data (core freeSkatePause): our items go before its way out (Quit).
export const FREE_SKATE_PAUSE: levelPauseMenu.PauseMenuData = {
    source: FREE_SKATE_PAUSE_SOURCE,
    script: FREE_SKATE_PAUSE_SCRIPT,
    itemCommands: ["make_sprite_menu_item", "make_theme_menu_item"],
    shared: FREE_SKATE_SHARED,
    unmapped: FREE_SKATE_UNMAPPED,
    decided: FREE_SKATE_DECIDED,
    waysOut: new Set(["leave_game"]),
};

// THUG1's create_pause_menu evaluated for the level `base` (THUG1's level name: its load script is load_<base>) in free
// skate. Null: THUG1's gamemenu.qb has no create_pause_menu.
export function levelPause(
    sources: readonly scriptPort.Source[],
    base: string,
    nameText: (name: number) => string,
): levelPauseMenu.LevelPause | null {
    return levelPauseMenu.freeSkatePause(sources, FREE_SKATE_PAUSE, base, nameText);
}

// The level's pause list (NeverScript, for the level's .qb).
export function levelPauseNs(pause: levelPauseMenu.LevelPause, nameText: (name: number) => string): string {
    return levelPauseMenu.levelPauseNs(pause, "thug1_pause_", () => false, nameText);
}
