// NOT ORIGINAL (round T1MUSIC) - thug1_music.ts: THUG1's playlist, the tracks its song loader locks, the songs' files.

import assert from "node:assert/strict";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { test } from "node:test";
import * as qb from "thug2-level-converter-core/level_port/qb.ts";
import * as scriptPort from "thug2-level-converter-core/level_port/script_port.ts";
import { lockedTracks, musicFile, playlist, writeMusic } from "./thug1_music.ts";

function u32(value: number): Buffer {
    const b = Buffer.alloc(4);
    b.writeUInt32LE(value >>> 0, 0);
    return b;
}

// (the file's name table: the names the tests read back as text)
const NAMED = ["KISS_SONGS_UNLOCKED"];

type Part = string | number | [string] | { int: number };

// A .qb's tokens: a name, a raw token byte, a string, an integer; 0x01 ends each line.
function qbFile(lines: Part[][]): Buffer {
    const parts: Buffer[] = [];
    for (const line of lines) {
        for (const token of line) {
            if (typeof token === "number") parts.push(Buffer.from([token]));
            else if (Array.isArray(token)) {
                const text = Buffer.from(`${token[0]}\0`, "latin1");
                parts.push(Buffer.from([0x1b]), u32(text.length), text);
            } else if (typeof token === "object") parts.push(Buffer.from([0x17]), u32(token.int));
            else parts.push(Buffer.from([0x16]), u32(qb.checksum(token)));
        }
        parts.push(Buffer.from([0x01]));
    }
    for (const name of NAMED) {
        parts.push(Buffer.from([0x2b]), u32(qb.checksum(name)), Buffer.from(`${name}\0`, "latin1"));
    }
    parts.push(Buffer.from([0x00]));
    return Buffer.concat(parts);
}

const song = (band: string, title: string, genre: number, file: string): Part[] => [
    0x03,
    "band",
    0x07,
    [band],
    "track_title",
    0x07,
    [title],
    "genre",
    0x07,
    { int: genre },
    "path",
    0x07,
    [`music\\vag\\songs\\${file}`],
    0x04,
];

// THUG1's skater_sfx.qb in small: two songs, the second locked behind a flag by its index global.
const SFX = qbFile([
    ["locked_track1", 0x07, { int: 1 }],
    [0x23, "LoadPermSongs"],
    [0x25, 0x39, "GetGlobalFlag", "flag", 0x07, "KISS_SONGS_UNLOCKED"],
    ["ChangeTrackState", "locked_track1", "off"],
    [0x28],
    [0x24],
    [
        "playlist_tracks",
        0x07,
        0x05,
        ...song("Aceyalone", "Rapps on Deck", 1, "Aceyalone"),
        ...song("Kiss", "Lick It Up", 2, "KissLick"),
        0x06,
    ],
]);

test("THUG1's playlist: playlist_tracks in its order, its genres", () => {
    const sfx = new scriptPort.Source(SFX, "skater_sfx.qb");
    assert.deepEqual(playlist(sfx), [
        { file: "Aceyalone", band: "Aceyalone", title: "Rapps on Deck", genre: 1 },
        { file: "KissLick", band: "Kiss", title: "Lick It Up", genre: 2 },
    ]);
});

test("the tracks LoadPermSongs switches off until a flag: by their index global", () => {
    const sfx = new scriptPort.Source(SFX, "skater_sfx.qb");
    const names = new Map([[qb.checksum("KISS_SONGS_UNLOCKED"), "KISS_SONGS_UNLOCKED"]]);
    assert.deepEqual([...lockedTracks(sfx, names)], [[1, "KISS_SONGS_UNLOCKED"]]);
});

test("the songs copied under the career's names, the playlist in THUG1's order with the lock", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "t1music"));
    try {
        const music = path.join(dir, "music");
        fs.mkdirSync(music);
        fs.writeFileSync(path.join(music, musicFile("Aceyalone")), "BIKi1");
        fs.writeFileSync(path.join(music, musicFile("KissLick")), "BIKi2");
        const sfx = new scriptPort.Source(SFX, "skater_sfx.qb");
        const out = path.join(dir, "out");
        const report: string[] = [];
        const songs = writeMusic([sfx], music, out, report);
        assert.equal(songs.length, 2);
        assert.equal(songs[0]!.path, "music\\thug1_aceyalone");
        assert.equal(songs[1]!.locked_by, "KISS_SONGS_UNLOCKED");
        assert.equal(
            fs.readFileSync(path.join(out, "streams", "music", musicFile("thug1_kisslick")), "latin1"),
            "BIKi2",
        );
        // (a song's file missing: no soundtrack - THUG1's scripts address the songs by their places)
        fs.rmSync(path.join(music, musicFile("Aceyalone")));
        assert.deepEqual(writeMusic([sfx], music, path.join(dir, "out2"), report), []);
    } finally {
        fs.rmSync(dir, { recursive: true, force: true });
    }
});

test("a song's file: the checksum of its own name - not THUG2's song of the same file name", () => {
    assert.match(musicFile("thug1_aceyalone"), /^[0-9a-f]{8}\.bik$/);
    assert.notEqual(musicFile("thug1_aceyalone"), musicFile("aceyalone"));
});
