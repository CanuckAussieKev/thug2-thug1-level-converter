// NOT ORIGINAL - tests of the THUG1 converter's level naming (no game data): THUG1's own names unless THUG2 uses them,
// the compatibility profile's choices (TP-30), --legacy-names, the skies.

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct, Vector } from "thug2-level-converter-core/level_port/qb.ts";
import { zfightGates } from "thug2-level-converter-core/level_port/zfight_gate.ts";
import { applyTextEdits, DRIVING_EDITS } from "./driving.ts";
import * as portChanges from "./port_changes.ts";
import {
    applySpawns,
    COMPAT,
    faceFlags,
    levelName,
    netTriggersOff,
    ownName,
    setCompat,
    skyName,
} from "./thug1_levels.ts";

const struct = (level: string, load: string): Struct =>
    new Struct([
        [new Name(checksum("level")), level],
        [new Name(checksum("load_script")), new Name(checksum(load))],
    ]);

test("faceFlags: THUG1's camera bit 0x80 kept as THUG1 has it, in every level (round FIX B2)", () => {
    // Read by hand: THUG1's Data\pre\DJcol.pre, Levels\DJ\DJ.col.xbx, object 228, face 0 - bytes `84 20`: flags
    // 0x2084 (0x80 on the solid world, as THUG1's DJ ships; THUG1's camera ignores 0x90 - THUG1 exe 0x0044C80E
    // push 0x90). The port keeps 0x84 (0x2000 dropped), not the inverted 0x4 the converters made before.
    assert.equal(faceFlags(0x2084), 0x84);
    // a face without 0x80 stays without (only 0x2000 dropped)
    assert.equal(faceFlags(0x2004), 0x4);
});

test("ownName: the level= of a structure loaded by Load_<level>", () => {
    assert.equal(ownName(struct("NJ", "Load_NJ")), "nj");
    assert.equal(ownName(struct("hn", "Load_hn")), "hn");
    assert.equal(ownName(struct("mainmenu", "Load_SkateShop")), null); // (THUG1's front end shop)
    assert.equal(ownName(undefined), null);
});

test("levelName: THUG1's own name, thug1_ when THUG2 has it, the profile's choice, legacy", () => {
    const thug2 = new Set(["Load_SE", "Load_SC", "Load_TestLevel"].map((s) => checksum(s)));
    setCompat("thugpro");
    assert.equal(COMPAT.levelNames.get("se"), "hh");
    assert.equal(levelName("NJ", struct("NJ", "Load_NJ"), thug2), "nj");
    assert.equal(levelName("SC", struct("SC", "Load_SC"), thug2), "thug1_sc");
    assert.equal(levelName("SE", struct("SE", "Load_SE"), thug2), "hh");
    assert.equal(levelName("NJ_Skateshop", undefined, thug2), "thug1_nj_skateshop");
    assert.equal(levelName("NJ", struct("NJ", "Load_NJ"), thug2, true), "thug1_nj");
    setCompat("none");
    assert.equal(levelName("SE", struct("SE", "Load_SE"), thug2), "thug1_se");
    setCompat("thugpro");
});

test("skyName follows the level's name", () => {
    assert.equal(skyName("SE", "hh", "SE_Sky"), "hh_sky");
    assert.equal(skyName("NJ", "nj", "NJ_Sky"), "nj_sky");
    assert.equal(skyName("SC", "thug1_sc", "SC_Sky"), "thug1_sc_sky");
    assert.equal(skyName("NJ_Skateshop", "thug1_nj_skateshop", "NJ_Sky"), "thug1_nj_sky");
});

test("TP-31 applySpawns: moves, re-types, renames and reorders the spawns, Links following", () => {
    const names = new Map<number, string>();
    const nm = (t: string): Name => {
        names.set(checksum(t), t);
        return new Name(checksum(t));
    };
    const restart = (name: string, types: string[], x: number, links: number[] = []): Struct =>
        new Struct([
            [nm("Pos"), new Vector("vector", [x, 0, 0])],
            [nm("Name"), nm(name)],
            [nm("Class"), nm("Restart")],
            [nm("restart_types"), types.map(nm)],
            ...(links.length ? ([[nm("Links"), links]] as [Name, number[]][]) : []),
        ]);
    const nodes = [
        restart("A", ["Player1", "Multiplayer"], 0),
        new Struct([
            [nm("Name"), nm("Rail")],
            [nm("Class"), nm("RailNode")],
            [nm("Links"), [2]],
        ]),
        restart("B", ["Multiplayer"], 1),
        restart("C", ["Multiplayer", "Horse"], 2, [0]),
    ];
    const line = applySpawns(
        nodes,
        names,
        {
            moved: { B: { pos: [5, 6, 7], angles: [0, 1, 0] } },
            types: { C: ["Player1"] },
            renamed: { A: "_A" },
            order: ["B", "A"],
        },
        "T",
    );
    assert.match(line, /B moved, C \[Player1\], A -> _A, spawn order/);
    const at = (i: number): string => names.get((nodes[i]!.get("Name") as Name).value)!;
    assert.deepEqual([at(0), at(1), at(2), at(3)], ["B", "Rail", "_A", "C"]);
    assert.deepEqual((nodes[0]!.get("Pos") as Vector).values, [5, 6, 7]);
    assert.deepEqual(nodes[1]!.get("Links"), [0]); // (the rail linked to B, now at 0)
    assert.deepEqual(nodes[3]!.get("Links"), [2]); // (C linked to A, now at 2)
    assert.throws(() => applySpawns(nodes, names, { order: ["B"] }, "T"));
});

test("PC-THUG1-21 / 22: THUGPRO's VC <-> SJ arrows and the limo's emptied scripts taken back, the kill zone kept", () => {
    const targets = (code: string): string[] => (COMPAT.new.get(code)?.entries ?? []).map((e) => e.target);
    setCompat("thugpro");
    for (const name of ["TRG_SCJ_arrow_01", "TRG_Restart_SJVC", "transition_arrowScript", "trp_death_SJScript"])
        assert.ok(!targets("vc").includes(name), name);
    assert.ok(!targets("vc").includes("TRG_drive_veh_limoScript"));
    assert.ok(!targets("vc").includes("VC_startup"));
    assert.ok(targets("vc").includes("TRG_drive_veh_leafScript")); // (the leaf blower stays THUGPRO's: not counted)
    assert.ok(!targets("sj").some((t) => /arrow|VCSJ/i.test(t)));
    assert.ok(!targets("vc").some((t) => /transition_arrow/i.test(t)));
    assert.ok(!(COMPAT.edits.get("vc")?.created_at_start?.off ?? []).includes("trp_death_SJ"));
    assert.deepEqual(COMPAT.edits.get("vc")?.created_at_start?.on, ["TRG_drive_veh_leaf"]);
    assert.deepEqual(portChanges.wonGoals(COMPAT.portChanges).get("vc"), ["VC_Goal_Race4"]);
    assert.equal(portChanges.drivingFiles(COMPAT.portChanges).length, 2);
    // (--no-port-changes: THUGPRO's entries as they are, no driving)
    setCompat("thugpro", true, false);
    assert.ok(targets("vc").includes("TRG_SCJ_arrow_01"));
    assert.ok(targets("vc").includes("TRG_drive_veh_limoScript"));
    assert.ok((COMPAT.edits.get("vc")?.created_at_start?.off ?? []).includes("trp_death_SJ"));
    assert.equal(portChanges.wonGoals(COMPAT.portChanges).size, 0);
    assert.deepEqual(portChanges.drivingFiles(COMPAT.portChanges), []);
    // (--compat none: no THUGPRO entries to take back; the driving stays ours)
    setCompat("none");
    assert.equal(COMPAT.new.size, 0);
    assert.equal(portChanges.drivingFiles(COMPAT.portChanges).length, 2);
    setCompat("thugpro");
});

test("PC-THUG1-22 applyTextEdits: each THUG1 text replaced once, CRLF read as LF; missing or twice is an error", () => {
    assert.equal(applyTextEdits("a \r\nb \r\n", [["a \n", "x \n"]], "f"), "x \nb \n");
    assert.throws(() => applyTextEdits("a \n", [["b \n", "x \n"]], "f"));
    assert.throws(() => applyTextEdits("a \na \n", [["a \n", "x \n"]], "f"));
    // (the files PC-THUG1-22 installs have their THUG2 edits)
    for (const file of portChanges.drivingFiles(portChanges.load())) assert.ok(DRIVING_EDITS[file.toLowerCase()]);
});

// z-fighting gates (thug2-level-converter-core/level_port/zfight_gate.ts): each level as the converter wrote and resolved it, at most
// what it was when the gate was set (2026-10-25, C:\Games\THUG2-4) - skipped
// where there is no such conversion (THUG2_ZFIGHT_GAME: the game folder, default the main install).
zfightGates("thug1", {
    fl: 765, // measured 452
    hh: 1127, // measured 741
    hi: 988, // measured 630
    hn: 203, // measured 2
    nj: 714, // measured 411
    ny: 723, // measured 418
    ru: 289, // measured 71
    sc2: 200, // measured 0
    sd: 490, // measured 232
    sj: 2814, // measured 2091
    thug1_dj: 484, // measured 227
    thug1_nj_skateshop: 440, // measured 192
    thug1_ph: 202, // measured 1
    thug1_sc: 202, // measured 1
    vc: 477, // measured 221
    vn: 248, // measured 38
});

test("TP-77: a trigger script THUGPRO took off runs outside network games only; kill zones left to TP-76 (round FIX B6)", () => {
    // (THUGPRO's nj_scripts.prx gives TRG_G_PS_MuskaSUV no TriggerScript; THUG1's NJ.qb: TRG_G_PS_MuskaSUVScript - audit set2 C14)
    const text =
        "NJ_NodeArray = [\n    {\n        Name=TRG_G_PS_MuskaSUV\n        Class=Vehicle\n        TriggerScript=TRG_G_PS_MuskaSUVScript\n    }\n" +
        "    {\n        Name=TRG_Other\n        TriggerScript=TRG_OtherScript\n    }\n" +
        "    {\n        Name=TRGP_Kill\n        TriggerScript=TRGP_KillScript\n    }\n]\n";
    const kills = new Map([[checksum("TRGP_KillScript"), "SK3_KillSkater"]]);
    const got = netTriggersOff(text, ["TRG_G_PS_MuskaSUV", "TRGP_Kill", "Not_There"], kills);
    assert.equal(got.nodes, 1);
    assert.match(
        got.text,
        /Name=TRG_G_PS_MuskaSUV\n\s+Class=Vehicle\n\s+TriggerScript=thug2decomp_net_TRG_G_PS_MuskaSUV\n/,
    );
    assert.match(got.text, /TriggerScript=TRG_OtherScript/);
    assert.match(got.text, /TriggerScript=TRGP_KillScript/);
    assert.ok(
        got.text.endsWith(
            "script thug2decomp_net_TRG_G_PS_MuskaSUV {\n    if InNetGame {\n    } else {\n        TRG_G_PS_MuskaSUVScript <...> \n    }\n}\n",
        ),
    );
    assert.deepEqual(netTriggersOff(text, [], kills), { text, nodes: 0 });
});
