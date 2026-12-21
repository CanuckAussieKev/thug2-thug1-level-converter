// NOT ORIGINAL - THUG1's prefix= as THUG2 finds it (round T1GAP5).
//
// THUG1's Create / Kill / Visible / Invisible prefix= (and its goal code's `create prefix=<geo_prefix>`, TRG_<geo_prefix>,
// the proset NOT forms - goal_utilities.qb goal_create_geo_prefix / goal_create_proset_geom) find every node whose name
// starts with the text. THUG2's find only a name's parts before each '_' and before its closing digits (the engine's
// node_prefixes.cpp add_node_array): New Jersey's "Help Eric" (NJ_Goal_Gaps5) makes its barrier triggers
// TRGP_G_Gaps5_CarTrigger01... with `Create prefix="TRGP_G_Gaps5_Car"` - in THUG2 they were never made, so no StartGap /
// EndGap ran and the stage could not be won. The level's <node array>_string_prefixes lists the texts its scripts pass
// that THUG2's rule misses for some node; the engine finds those nodes by them too (as for THPS3's and THPS4's levels).

import { type Token, tokens } from "thug2-level-converter-core/level_port/qb.ts";

const NAME = 0x16;
const EQUALS = 0x07;
const STRINGS = new Set([0x1b, 0x1c]);

const KNOWN = new Map<number, string>(
    [
        "prefix",
        "geo_prefix",
        "init_geo_prefix",
        "proset_prefix",
        "trigger_prefix",
        "trg_prefix",
        "geo_not_prefix",
        "trg_not_prefix",
    ].map((k) => [keyChecksum(k), k]),
);

function keyChecksum(text: string): number {
    // (the game's checksum: CRC-32 of the lower-case text, not inverted at the end)
    let crc = 0xffffffff;
    for (const byte of Buffer.from(text.toLowerCase(), "latin1")) {
        crc ^= byte;
        for (let k = 0; k < 8; k++) crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
    return crc >>> 0;
}

// THUG1's GoalManager_GetProsetNotPrefix: the text without its last character, then "NOT_" ("ProSet1_" ->
// "ProSet1NOT_"), as THPS4's.
export function prosetNotPrefix(text: string): string {
    return `${text.slice(0, -1)}NOT_`;
}

// Every `<key>="text"` in a QB file (scripts and globals: a goal's parameters) whose key names a prefix - `prefix`, or any
// key ending _prefix (`names` gives the key's text). A geo_prefix / proset_prefix also gives the forms goal_utilities
// makes of it: TRG_X, the NOT form and TRG_ of that.
export function passedPrefixes(files: Iterable<Uint8Array>, names: ReadonlyMap<number, string>): Set<string> {
    const out = new Set<string>();
    for (const data of files) {
        const toks: Token[] = [...tokens(data, true)];
        toks.forEach(([, t, p], k) => {
            const eq = toks[k + 1];
            const v = toks[k + 2];
            if (t !== NAME || eq?.[1] !== EQUALS || v === undefined || !STRINGS.has(v[1])) return;
            const key = p.readUInt32LE(0);
            const keyText = names.get(key) ?? KNOWN.get(key) ?? "";
            if (!/(^|_)prefix$/i.test(keyText)) return;
            const text = v[2].toString("latin1").replace(/\0.*$/s, "");
            if (!text) return;
            out.add(text);
            if (/^(geo|proset)_prefix$/i.test(keyText)) {
                const not = prosetNotPrefix(text);
                for (const x of [text, not]) {
                    out.add(x);
                    out.add(`TRG_${x}`);
                }
            }
        });
    }
    return out;
}

// Whether THUG2's rule finds `name` by `prefix` (any case): the part before a '_' (not "TRG"), or before the closing
// digits.
export function thug2Finds(name: string, prefix: string): boolean {
    if (name.length <= prefix.length || name.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase())
        return false;
    if (name[prefix.length] === "_" && prefix.toLowerCase() !== "trg") return true;
    return /^\d+$/.test(name.slice(prefix.length)) && !/\d$/.test(prefix);
}

// The prefixes THUG1 finds a node by and THUG2 doesn't: `prefixes` against the node names, sorted.
export function stringPrefixes(prefixes: Iterable<string>, names: Iterable<string>): string[] {
    const all = [...names];
    const out = new Set<string>();
    for (const p of prefixes) {
        const lower = p.toLowerCase();
        if (all.some((n) => n.length >= p.length && n.toLowerCase().startsWith(lower) && !thug2Finds(n, p))) out.add(p);
    }
    return [...out].sort();
}

// The level's global of them (NeverScript), or "" when there are none.
export function stringPrefixesNs(nodeArray: string, prefixes: readonly string[]): string {
    if (!prefixes.length) return "";
    return `${nodeArray}_string_prefixes = [\n${prefixes.map((p) => `    ${JSON.stringify(p)}`).join("\n")}\n]\n`;
}
