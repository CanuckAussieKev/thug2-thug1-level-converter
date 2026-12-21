import assert from "node:assert/strict";
import { test } from "node:test";
import { prosetNotPrefix, stringPrefixes, stringPrefixesNs, thug2Finds } from "./thug1_prefixes.ts";

test("thug2Finds: THUG2's rule - before a '_' (not TRG) or before the closing digits", () => {
    assert.ok(thug2Finds("TRGP_G_Gaps5_CarTrigger01", "TRGP_G_Gaps5"));
    assert.ok(thug2Finds("TRGP_G_Gaps5_CarTrigger01", "TRGP_G_Gaps5_CarTrigger"));
    assert.ok(!thug2Finds("TRGP_G_Gaps5_CarTrigger01", "TRGP_G_Gaps5_Car"));
    assert.ok(!thug2Finds("TRG_Ped_Skater01", "TRG"));
    assert.ok(!thug2Finds("GO_G_Counter4_Pickup_03", "GO_G_Counter4_Pickup_03"));
});

test("stringPrefixes: the texts THUG1 finds a node by and THUG2 doesn't (NJ's Help Eric barrier triggers)", () => {
    const names = ["TRGP_G_Gaps5_CarTrigger01", "TRGP_G_Gaps5_CarTrigger02", "TRGP_G_Gaps5_Combo01", "G_Gaps5_Bar05"];
    assert.deepEqual(stringPrefixes(["TRGP_G_Gaps5_Car", "TRGP_G_Gaps5_Combo01", "TRGP_G_Gaps5", "NOTHING_"], names), [
        "TRGP_G_Gaps5_Car",
        "TRGP_G_Gaps5_Combo01",
    ]);
    assert.equal(stringPrefixesNs("NJ_NodeArray", []), "");
    assert.equal(
        stringPrefixesNs("NJ_NodeArray", ["TRGP_G_Gaps5_Car"]),
        'NJ_NodeArray_string_prefixes = [\n    "TRGP_G_Gaps5_Car"\n]\n',
    );
});

test("prosetNotPrefix: the text without its last character, then NOT_", () => {
    assert.equal(prosetNotPrefix("ProSet1_"), "ProSet1NOT_");
});
