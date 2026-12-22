// (round REACH2) The reachability audit's allow-list, and the gate itself when a convert is at hand:
// THUG1_REACH_STAGING=<convert output> THUG1_REACH_THUG2=<THUG2 game folder> THUG1_REACH_THUG1=<THUG1>
// [THUG1_REACH_ENGINE=<the decomp's tools/pipeline/menu_level/engine_started_scripts.json> - the counts were taken
// with it]. Every level the staging holds is audited; its counts must be the allow-list's (fewer: lower the entry).

import assert from "node:assert/strict";
import * as fs from "node:fs";
import { test } from "node:test";
import { checksum as qbChecksum } from "thug2-level-converter-core/level_port/qb.ts";
import { defaultAliases, gate, readAllowList } from "thug2-level-converter-core/level_port/reach.ts";
import { auditLevels, engineStartedScripts } from "thug2-level-converter-core/level_port/reach_load.ts";
import { ALLOW_FILE, auditInputs, mechanism, onlyDuplicateTrigger } from "./thug1_reach.ts";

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
    skip: !STAGING || !THUG2 || !THUG1 ? "THUG1_REACH_STAGING / _THUG2 / _THUG1 not set" : false,
}, () => {
    assert.ok(fs.existsSync(STAGING!), STAGING);
    const engine = ENGINE ? engineStartedScripts(ENGINE) : [];
    const levels: string[] = [];
    const each = function* () {
        for (const l of auditInputs(STAGING!, THUG1!, THUG2!, engine)) {
            levels.push(l.source.level);
            yield l;
        }
    };
    const result = auditLevels(each(), { aliases: defaultAliases("thug1"), mechanism: (f, l) => mechanism(f, l) });
    const errors = gate(result.findings, readAllowList(ALLOW_FILE), levels);
    assert.deepEqual(errors, []);
});

// (round REACH-T1SCRIPTS) a script whose whole body is DuplicateTrigger (THUG1's classic levels' second gap triggers)
test("onlyDuplicateTrigger", () => {
    const n = (t: string): { t: number; p: Uint8Array } => ({
        t: 0x16,
        p: Buffer.from(new Uint32Array([qbChecksum(t)]).buffer),
    });
    const eol = { t: 0x01, p: new Uint8Array() };
    assert.equal(onlyDuplicateTrigger([eol, n("DuplicateTrigger"), eol]), true);
    assert.equal(onlyDuplicateTrigger([n("DuplicateTrigger"), eol, n("PH_Post_Gap")]), false);
    assert.equal(onlyDuplicateTrigger(undefined), false);
});
