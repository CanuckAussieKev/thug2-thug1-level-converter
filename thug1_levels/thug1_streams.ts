// NOT ORIGINAL (round T1NJGOALS) - THUG1's streams for its ported career: the speech and sounds THUG1 plays from its
// Data\streams\pcm (pcm.wad + pcm.dat, THUG2's own form: u32 count, then u32 checksum, offset, size a stream - every one
// Bink audio, "BIKi"), packed as the career's stream pack (core stream_pack.ts: <staging>\streams\thug1\, which
// make_menu_level installs and the decomp's engine adds to the game's stream index - src/engine/audio/stream.cpp).
//
// The whole of THUG1's pcm.wad, not the names its scripts spell: THUG1's goal givers speak by names the engine builds
// while the game runs - a goal's start line is "<pro>_<goal>_camAnim<NN>" (with "_lip" when the line has a lip-sync
// animation, a difficulty or speaker before it - the decomp's game/goals/goal_ped.cpp get_voice_clip_key, the names
// THUG1's are by: Sparrow_NJ_Goal_Gaps5_CamAnim01_lip is in THUG1's pcm.dat), its waiting lines "<pro>_Far<NN>"... -
// none written in a script (New Jersey's Eric spoke no line: the career had none of THUG1's 2385 streams). Every one of
// them, those whose names THUG2's pcm.dat (258) or another ported game's pack has too: while THUG1's career runs the
// engine looks its own pack up first (its career entry's stream_packs - make_menu_level; src/engine/audio/stream.h
// prefer_stream_packs; round T1VOICE, the user's decision), so such a name plays THUG1's recording there - and THUG2's
// own outside it, as before.
//
// (round T1VOICE) And the lip sync that goes with them: THUG1's Data\fam\<checksum of the stream's name>.fam (506 - the
// goal givers' mouths: its goal_play_stream adds a partialAnim jawRotation of the stream's name, the animation its engine
// loaded from "fam\%08x.fam" - THUG.exe's string, THUG2's too) are animations in THUG2's .ska form (version 1,
// compressed, partial, 55 bones - THPS5_human's and Ped_Female's: THUG1's people's skeletons), taken as they are into
// the pack's fam folder, <staging>\streams\thug1\fam\<checksum>.fam.xbx (THUG2's fam files' name), where the engine
// loads a pack stream's fam from (audio::stream_fam_file) - never THUG2's fam of the same name, which moves a mouth to
// another recording.

import * as fs from "node:fs";
import * as path from "node:path";
import * as streamPack from "thug2-level-converter-core/level_port/stream_pack.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";

export const GAME = "thug1";

// THUG1's pcm.dat entries: checksum -> [offset, size] (none when it isn't there).
export function readIndex(index: Buffer): Map<number, [number, number]> {
    const out = new Map<number, [number, number]>();
    const count = index.length >= 4 ? index.readUInt32LE(0) : 0;
    for (let k = 0; k < count && 16 + k * 12 <= index.length; k++)
        out.set(index.readUInt32LE(4 + k * 12), [index.readUInt32LE(8 + k * 12), index.readUInt32LE(12 + k * 12)]);
    return out;
}

// THUG2's animation header (src/formats/anim_format.h): u32 version (1), u32 flags - compressed (0x800000) or float
// keys (0x10000000) -, u32 duration (a float), then the bone count first in the keys' header.
const ANIM_COMPRESSED = 0x800000;
const ANIM_FLOAT_KEYS = 0x10000000;
export function famReadable(data: Buffer): boolean {
    if (data.length < 16 || data.readUInt32LE(0) !== 1) return false;
    const flags = data.readUInt32LE(4);
    return (flags & (ANIM_COMPRESSED | ANIM_FLOAT_KEYS)) !== 0;
}

// THUG1's fam files (Data\fam\<8 hex digits>.fam) into <pack>\fam\<the same>.fam.xbx; its report line. `streams`:
// the pack's streams' checksums (a fam of none is copied too - nothing dropped - and counted).
export function writeFams(thug1Data: string, pack: string, streams: ReadonlySet<number>): string {
    const famDir = findCaseless(thug1Data, "fam");
    const outDir = path.join(pack, "fam");
    fs.rmSync(outDir, { recursive: true, force: true });
    if (famDir === null) return "lip sync: THUG1's Data\\fam not found - its speech moves no mouths";
    let copied = 0;
    let unreadable = 0;
    let noStream = 0;
    for (const name of fs.readdirSync(famDir).sort()) {
        const m = /^([0-9a-f]{8})\.fam$/i.exec(name);
        if (m === null) continue;
        const data = fs.readFileSync(path.join(famDir, name));
        if (!famReadable(data)) {
            unreadable += 1;
            continue;
        }
        if (!streams.has(Number.parseInt(m[1]!, 16))) noStream += 1;
        fs.mkdirSync(outDir, { recursive: true });
        fs.writeFileSync(path.join(outDir, `${m[1]!.toLowerCase()}.fam.xbx`), data);
        copied += 1;
    }
    return (
        `lip sync: ${copied} of THUG1's fam files (streams\\${GAME}\\fam)` +
        (noStream ? `; ${noStream} name no stream of THUG1's` : "") +
        (unreadable ? `; ${unreadable} not animations THUG2 reads - left out` : "")
    );
}

// The pack written into <out>\streams\thug1\ from THUG1's Data folder (`thug1Data`), with its fams; its report lines.
// `thug2Dir`: THUG2's install - its streams of the same names are only counted (the engine picks by the career).
export function writeStreams(thug1Data: string, thug2Dir: string, out: string): string[] {
    const indexFile = findCaseless(thug1Data, "streams", "pcm", streamPack.INDEX);
    const wadFile = findCaseless(thug1Data, "streams", "pcm", streamPack.WAD);
    if (indexFile === null || wadFile === null) {
        streamPack.writeStreamPack(out, GAME, []);
        return ["streams: THUG1's Data\\streams\\pcm not found - the career has none of its speech"];
    }
    const have = streamPack.thug2Streams(thug2Dir);
    const entries = readIndex(fs.readFileSync(indexFile));
    const wad = fs.openSync(wadFile, "r");
    const streams: streamPack.Stream[] = [];
    let shared = 0;
    let bytes = 0;
    try {
        for (const [checksum, [offset, size]] of entries) {
            if (have.has(checksum)) shared++;
            const data = Buffer.alloc(size);
            fs.readSync(wad, data, 0, size, offset);
            streams.push({ checksum, data });
            bytes += size;
        }
    } finally {
        fs.closeSync(wad);
    }
    const pack = streamPack.writeStreamPack(out, GAME, streams);
    return [
        `streams: ${streams.length} of THUG1's ${entries.size} (streams\\${GAME}, ${(bytes / 1e6).toFixed(1)} MB) - its` +
            ` speech and sounds; ${shared} of their names THUG2's too (THUG1's play in its career)`,
        pack === null ? "lip sync: no pack" : writeFams(thug1Data, pack, new Set(entries.keys())),
    ];
}
