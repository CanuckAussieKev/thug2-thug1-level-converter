// NOT ORIGINAL (round T1MUSIC) - THUG1's soundtrack for its ported career: the songs THUG1 plays, from the user's own
// THUG1, and the career's playlist - the mechanism THPS3's and THPS4's careers use (their converters' *_music.ts; the
// content pipeline's ported_careers.ts `music`, the decomp's engine/audio/music_player.h use_soundtrack).
//
// THUG1 (PC):
//   - its playlist is skater_sfx.qb's global playlist_tracks - {band track_title genre path} per song, as THUG2's -, which
//     its LoadPermSongs adds to the music player in that order (AddMusicTrack <path>, titled "band: track_title"). Its
//     genres are THUG2's three (soundoptions.qb: 0 Punk, 1 Hip Hop, 2 Rock/Other);
//   - LoadPermSongs then switches tracks off until a global flag is set (`if ! GetGlobalFlag flag=KISS_SONGS_UNLOCKED
//     { ChangeTrackState locked_track1 off ... }` - the two KISS songs, by their index globals): the career keeps that
//     per song (`locked_by`, the flag's name - the career's own flag, THUG1's global flags being its flags by name);
//     THUG1's level scripts that set the flag switch the tracks on by the same indexes (ChangeTrackState locked_track1
//     on, PlayTrack 33), so the playlist keeps THUG1's order, every song;
//   - a song is Data\streams\music\<checksum of the path's last part>.bik - Bink audio, the very format of THUG2's own.
// So a song is copied as it is into <staging>\streams\music\<checksum of "thug1_<name>">.bik (the data overlay's music is
// looked up before the game's: THUG1's file of a name THUG2's songs also use would replace THUG2's), and the career's
// `music` (careers/thug1.json) lists them.

import * as fs from "node:fs";
import * as path from "node:path";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import { Struct } from "thug2-level-converter-core/level_port/qb.ts";
import type * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";

export const PREFIX = "thug1_";
export const SFX_FILE = "skater_sfx.qb";

// A song of the career's playlist: its name as THUG2's AddMusicTrack takes it ("music\thug1_aceyalone"), the artist,
// title and genre THUG2's screens show, and the flag it waits for (off until the career's flag of that name is set).
export interface Song {
    path: string;
    band: string;
    title: string;
    genre: number;
    locked_by?: string;
}

// A playlist entry of THUG1's: its file's name (the path's last part, "Aceyalone"), artist, title, genre.
export interface Track {
    file: string;
    band: string;
    title: string;
    genre: number;
}

const c = qb.checksum;
const text = (v: qb.QbValue | undefined): string => (typeof v === "string" ? v : "");

// playlist_tracks, in its order (an entry without a path is no song: left out, reported by the caller's count).
export function playlist(sfx: scriptPort.Source): Track[] {
    const list = sfx.globals.get(c("playlist_tracks"));
    if (!Array.isArray(list)) return [];
    const out: Track[] = [];
    for (const entry of list) {
        if (!(entry instanceof Struct)) continue;
        const file = text(entry.get("path")).split(/[\\/]/).pop() ?? "";
        if (!file) continue;
        const genre = entry.get("genre");
        out.push({
            file,
            band: text(entry.get("band")).trim(),
            title: text(entry.get("track_title")).trim(),
            genre: typeof genre === "number" ? genre : -1,
        });
    }
    return out;
}

// The tracks LoadPermSongs switches off while a global flag isn't set: track index -> the flag's name. Read from its
// `if ! GetGlobalFlag flag=<F> { ChangeTrackState <index> off }` - the index a number or a global of the file.
export function lockedTracks(sfx: scriptPort.Source, names: ReadonlyMap<number, string>): Map<number, string> {
    const out = new Map<number, string>();
    const body = sfx.scripts.get(c("LoadPermSongs"));
    if (body === undefined) return out;
    const getFlag = c("GetGlobalFlag");
    const flagKey = c("flag");
    const change = c("ChangeTrackState");
    const off = c("off");
    let waiting: string | null = null; // (the flag a negated test waits for, until its endif)
    for (let k = 0; k < body.length; k++) {
        const t = body[k]!;
        if (t.t === 0x28) waiting = null;
        else if (
            t.name() === getFlag &&
            body[k - 1]?.t === 0x39 &&
            body[k + 1]?.name() === flagKey &&
            body[k + 2]?.t === 0x07
        ) {
            const flag = body[k + 3]?.name();
            waiting = flag == null ? null : qb.nameText(flag, names);
        } else if (t.name() === change && waiting !== null && body[k + 2]?.name() === off) {
            const arg = body[k + 1]!;
            const at = arg.name();
            const value = at !== null ? sfx.globals.get(at) : arg.t === 0x17 ? arg.p.readInt32LE(0) : undefined;
            if (typeof value === "number") out.set(value, waiting);
        }
    }
    return out;
}

// The music file of a song name (THUG2's: Data\streams\music\<checksum>.bik - "%.8x", lower case).
export const musicFile = (name: string): string => `${c(name).toString(16).padStart(8, "0")}.bik`;

// THUG1's songs copied into <out>\streams\music\ and the career's playlist; report lines added to `report`. `sources`:
// THUG1's script files (qb.pre); `thug1Music`: its Data\streams\music. A song whose file is missing stops the soundtrack
// (none written): THUG1's scripts address the songs by their places in the list.
export function writeMusic(
    sources: readonly scriptPort.Source[],
    thug1Music: string,
    out: string,
    report: string[],
): Song[] {
    const sfx = sources.find((s) => s.label === SFX_FILE);
    if (sfx === undefined || !fs.existsSync(thug1Music)) {
        report.push(`music: THUG1's ${SFX_FILE} or Data\\streams\\music not found - the career keeps THUG2's music`);
        return [];
    }
    const names = new Map<number, string>();
    for (const s of sources) for (const [k, v] of s.names) if (!names.has(k)) names.set(k, v);
    const tracks = playlist(sfx);
    const locked = lockedTracks(sfx, names);
    const missing = tracks.filter((t) => findCaseless(thug1Music, musicFile(t.file)) === null);
    if (missing.length || !tracks.length) {
        report.push(
            `music: ${tracks.length ? `${missing.map((t) => t.file).join(", ")} not found in THUG1's Data\\streams\\music` : "no playlist_tracks"}` +
                ` - the career keeps THUG2's music`,
        );
        return [];
    }
    const folder = path.join(out, "streams", "music");
    fs.mkdirSync(folder, { recursive: true });
    const songs: Song[] = [];
    let bytes = 0;
    tracks.forEach((track, index) => {
        const data = fs.readFileSync(findCaseless(thug1Music, musicFile(track.file))!);
        const name = `${PREFIX}${track.file.toLowerCase()}`;
        fs.writeFileSync(path.join(folder, musicFile(name)), data);
        bytes += data.length;
        const song: Song = { path: `music\\${name}`, band: track.band, title: track.title, genre: track.genre };
        const flag = locked.get(index);
        if (flag !== undefined) song.locked_by = flag;
        songs.push(song);
    });
    const lockedText = [...locked].map(([i, f]) => `${tracks[i]?.file ?? i} until ${f}`).join(", ");
    report.push(
        `music: ${songs.length} songs (streams\\music, ${(bytes / 1e6).toFixed(1)} MB) - the career's playlist` +
            (lockedText ? `; off until their flag: ${lockedText}` : ""),
    );
    return songs;
}
