// (round REACH2) The reachability audit's allow-list, and the gate itself when a convert is at hand:
// THUG1_REACH_STAGING=<convert output> THUG1_REACH_THUG2=<THUG2 game folder> THUG1_REACH_THUG1=<THUG1>
// THUG1_REACH_ENGINE=<the decomp's tools/pipeline/menu_level/engine_started_scripts.json> (the counts are taken with
// it: required, round REACHGATES; the decomp's tools/reach_gates.ts sets all four). Every level the staging holds is audited; its counts must be the allow-list's (fewer: lower the entry).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";
import { defaultAliases, gate, readAllowList } from "thug2-level-converter-core/level_port/reach.ts";
import {
    auditLevels,
    engineStartedScripts,
    gateInputsProblem,
} from "thug2-level-converter-core/level_port/reach_load.ts";
import { ALLOW_FILE, auditInputs, mechanism } from "./thug1_reach.ts";

const KINDS = new Set([
    "lost node",
    "unreached node",
    "lost script",
    "thug2 stands in",
    "unreached script",
    "lost global",
    "unreached global",
    "prefix finds fewer",
    "prefix not passed",
]);

test("the allow-list: each entry a kind, a mechanism, counts per level and a GAP reason", () => {
    const allow = readAllowList(ALLOW_FILE);
    assert.ok(allow.entries.length > 0);
    const seen = new Set<string>();
    for (const e of allow.entries) {
        assert.ok(KINDS.has(e.kind), e.kind);
        assert.ok(e.mechanism.length > 0);
        assert.match(e.reason, /^GAP: \S/, `${e.kind} / ${e.mechanism}`);
        const key = `${e.kind}\t${e.mechanism}`;
        assert.ok(!seen.has(key), `listed twice: ${key}`);
        seen.add(key);
        for (const [level, n] of Object.entries(e.max)) assert.ok(Number.isInteger(n) && n > 0, `${key} ${level}`);
    }
});

const STAGING = process.env.THUG1_REACH_STAGING;
const THUG2 = process.env.THUG1_REACH_THUG2;
const THUG1 = process.env.THUG1_REACH_THUG1;
const ENGINE = process.env.THUG1_REACH_ENGINE;

test("the gate: what THUG1 reaches and the port doesn't is the allow-list's, no more, no less", {
    skip: !STAGING ? "THUG1_REACH_STAGING not set" : false,
}, () => {
    // (round REACHGATES) a staging given without the other inputs fails - never a silent skip or a count without them
    assert.ok(THUG2 && THUG1 && ENGINE, "THUG1_REACH_THUG2 / _THUG1 / _ENGINE must be set with THUG1_REACH_STAGING");
    assert.ok(fs.existsSync(STAGING!), STAGING);
    // (round REACHGATES) the counts are the engine list's and THUG2's qb_scripts.prx's: without them, fail - never count
    assert.equal(gateInputsProblem({ gate: true, engine: ENGINE, thug2: THUG2! }), null);
    const engine = engineStartedScripts(ENGINE!);
    const levels: string[] = [];
    const each = function* () {
        for (const l of auditInputs(STAGING!, THUG1!, THUG2!, engine)) {
            levels.push(l.source.level);
            yield l;
        }
    };
    const result = auditLevels(each(), { aliases: defaultAliases("thug1"), mechanism: (f) => mechanism(f) });
    const errors = gate(result.findings, readAllowList(ALLOW_FILE), levels);
    assert.deepEqual(errors, []);
});
