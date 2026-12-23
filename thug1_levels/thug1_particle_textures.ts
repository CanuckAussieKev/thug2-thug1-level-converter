// NOT ORIGINAL - THUG1's own particle textures for its levels' and its career's particle systems (round OWNPARTICLES,
// the user's decision D-153).
//
// THUG1's particle systems find their texture by name in the particle texture dictionary (a script's
// CreateParticleSystem texture=<name> - its skater's blood, skater_particlesys.qb texture=particle_test02 -, a
// ParticleObject node's Texture), which LoadParticleTexture "<path>" fills from Data\images\<path>.img: its start-up's
// permanent list (startup.qb load_permanent_assets: particles\dt_generic_particle01, bits\particle_test02,
// bits\blood_01, bits\splash, bits\snow, particles\dt_nj_flame02, particles\dt_ironblast01, particles\dt_barf02,
// bits\skidtrail - bits\skidtrail_ps2 off the Xbox) and each level's LoadAllParticleTextures (Levels.qb load_level runs
// it when the level has one: Hawaii's dt_generic_particle01, tw_particle_fire01, HI_cp_smoke...).
//
// THUG2 has pictures of most of those names, its own (THUG2's dictionary keys a texture by its file's name and loads
// nothing over a name it has - texture_dict.cpp filename_key), so by core's rule (level_port/particle_textures.ts,
// D-151 / D-153) each is THUG1's own texture under thug1_<name>: written beside the level (levels\<level>\
// thug1_<name>.img.xbx - THUG1's .img is THUG2's picture format, the version word aside), loaded by the level's
// LoadAllParticleTextures - the start-up's list and the level's own, as THUG1 had them loaded in the level - and every
// THUG1 reference renamed (ownTextureRenames: the level's, the career's and the skater layer's translators; a
// ParticleObject's Texture - thug1_port.ts NodePass). The textures are the ones THUG1 loads AND names as a texture
// (core ownParticleTextureNames) - blood_01 and the skid trails among them since round ENGINEPARTICLES (D-155): their
// bails' and ground tricks' TextureSplat name="blood_01" / Name="skidtrail" name them by a string. Snow and splash are
// named by no script - THUG1's engine drew them, the weather's (THUG1.exe 0x004AC9D0), as THUG2's engine draws THUG2's -
// and `snow` is also a Create-a-Skater part's desc_id and a rain mode in THUG1's scripts, which a rename would break:
// they are written and loaded as thug1_<name> too, not renamed (fileTextures: core ENGINE_PARTICLE_TEXTURES), and the
// engine draws them in a THUG1 level as THUG1's own (the level structure's source_game).

import * as fs from "node:fs";
import * as path from "node:path";
import {
    loadName,
    ownParticleTexture,
    ownParticleTextureFiles,
    ownParticleTextureNames,
    ownParticleTextureRenames,
    type ParticleSource,
    particleTextureLoads,
} from "thug2-level-converter-core/level_port/particle_textures.ts";
import { checksum } from "thug2-level-converter-core/level_port/qb.ts";
import { findCaseless } from "thug2-level-converter-core/lib/install.ts";

// The source game's id core's rule names its textures by.
export const GAME = "thug1";

// The name THUG1's own texture `name` is loaded and referenced by: thug1_<name>.
export const ownParticleTextureName = (name: string): string => ownParticleTexture(GAME, name);

// The paths the sources' scripts load particle textures from (core particleTextureLoads).
export function loads(sources: Iterable<ParticleSource>): string[] {
    return particleTextureLoads([...sources].flatMap((s) => [...s.scripts.values()]));
}

// THUG1's own particle textures among the sources: the names they load and name as a texture.
export function ownTextures(sources: readonly ParticleSource[]): string[] {
    return ownParticleTextureNames(loads(sources), sources);
}

// The translators' renames for THUG1's own particle textures (core ownParticleTextureRenames).
export function ownTextureRenames(sources: readonly ParticleSource[]): Record<string, string> {
    return ownParticleTextureRenames(GAME, ownTextures(sources));
}

// (round ENGINEPARTICLES) The textures a level writes and loads as THUG1's own, of its loads: its own textures and the
// ones THUG2's engine draws by name (core ownParticleTextureFiles) - by checksum, for writeTextures.
export function fileTextures(levelLoads: readonly string[], own: Iterable<string>): Set<number> {
    return new Set(ownParticleTextureFiles(levelLoads, own).map((n) => checksum(n)));
}

// THUG1's picture of a load (Data\images\<path>.img), or null.
export function pictureFile(thug1Data: string, load: string): string | null {
    const parts = load.split(/[\\/]/).filter((p) => p !== "");
    return findCaseless(thug1Data, "images", ...parts.slice(0, -1), `${parts.at(-1)!}.img`);
}

// A THUG1 picture as THUG2's .img.xbx: the same header and texels; the version word (+4) THUG2's own pictures carry, 8
// (THUG2's loaders don't read it - src/formats/image_format.h).
export function nativePicture(img: Buffer): Buffer {
    const out = Buffer.from(img);
    out.writeUInt32LE(8, 4);
    return out;
}

// Writes the level's own particle textures beside it (levelDir\thug1_<name>.img.xbx): of `levelLoads` (the start-up's
// and the level's, in order) those in `own`; the names written, and the loads THUG1 hasn't the picture of.
export function writeTextures(
    levelLoads: readonly string[],
    own: ReadonlySet<number>,
    thug1Data: string,
    levelDir: string,
): { written: string[]; missing: string[] } {
    const written: string[] = [];
    const missing: string[] = [];
    const seen = new Set<number>();
    for (const load of levelLoads) {
        const name = loadName(load);
        if (!own.has(checksum(name)) || seen.has(checksum(name))) continue;
        seen.add(checksum(name));
        const file = pictureFile(thug1Data, load);
        if (file === null) {
            missing.push(load);
            continue;
        }
        fs.mkdirSync(levelDir, { recursive: true });
        fs.writeFileSync(
            path.join(levelDir, `${ownParticleTexture(GAME, name)}.img.xbx`),
            nativePicture(fs.readFileSync(file)),
        );
        written.push(name);
    }
    return { written, missing };
}

// The level's load lines (NeverScript) for its own textures: each from the level's folder (the path under images\, as
// THPS3's and THPS4's levels load theirs) under its own name.
export function loadLines(level: string, written: readonly string[]): string[] {
    return written.map((t) => `    LoadParticleTexture "../levels/${level}/${ownParticleTexture(GAME, t)}" \n`);
}
