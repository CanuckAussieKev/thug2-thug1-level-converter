// NOT ORIGINAL (round T1NJGOALS) - THUG1's streams for its ported career: the speech and sounds THUG1 plays from its
// Data\streams\pcm (pcm.wad + pcm.dat, THUG2's own form: u32 count, then u32 checksum, offset, size a stream - every one
// Bink audio, "BIKi"), packed as the career's stream pack (core stream_pack.ts: <staging>\streams\thug1\, which
// make_menu_level installs and the decomp's engine adds to the game's stream index - src/engine/audio/stream.cpp).
//
// The whole of THUG1's pcm.wad, not the names its scripts spell: THUG1's goal givers speak by names the engine builds
// while the game runs - a goal's start line is "<pro>_<goal>_camAnim<NN>" (with "_lip" when the line has a lip-sync
// animation, a difficulty or speaker before it - the decomp's game/goals/goal_ped.cpp get_voice_clip_key, the names
// THUG1's are by: Sparrow_NJ_Goal_Gaps5_CamAnim01_lip is in THUG1's pcm.dat), its waiting lines "<pro>_Far<NN>"... -
// none written in a script (New Jersey's Eric spoke no line: the career had none of THUG1's 2385 streams). A stream
// THUG2's pcm.dat also has (258 of THUG1's, by checksum: shared names - FoundAllGaps, GoalSuccessStream, bails...) stays
// THUG2's: the engine reads the game's own index first and a pack's entry of a name it has is skipped
// (stream_pack.thug2Streams; the THPS3 / THPS4 packs the same).

import * as fs from "node:fs";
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

// The pack written into <out>\streams\thug1\ from THUG1's Data folder (`thug1Data`); its report line. `thug2Dir`: THUG2's
// install, whose streams of the same names stay its own.
export function writeStreams(thug1Data: string, thug2Dir: string, out: string): string {
    const indexFile = findCaseless(thug1Data, "streams", "pcm", streamPack.INDEX);
    const wadFile = findCaseless(thug1Data, "streams", "pcm", streamPack.WAD);
    if (indexFile === null || wadFile === null) {
        streamPack.writeStreamPack(out, GAME, []);
        return "streams: THUG1's Data\\streams\\pcm not found - the career has none of its speech";
    }
    const have = streamPack.thug2Streams(thug2Dir);
    const entries = readIndex(fs.readFileSync(indexFile));
    const wad = fs.openSync(wadFile, "r");
    const streams: streamPack.Stream[] = [];
    let shared = 0;
    let bytes = 0;
    try {
        for (const [checksum, [offset, size]] of entries) {
            if (have.has(checksum)) {
                shared++;
                continue;
            }
            const data = Buffer.alloc(size);
            fs.readSync(wad, data, 0, size, offset);
            streams.push({ checksum, data });
            bytes += size;
        }
    } finally {
        fs.closeSync(wad);
    }
    streamPack.writeStreamPack(out, GAME, streams);
    return (
        `streams: ${streams.length} of THUG1's ${entries.size} (streams\\${GAME}, ${(bytes / 1e6).toFixed(1)} MB) - its` +
        ` speech and sounds; ${shared} of THUG2's names kept THUG2's`
    );
}
