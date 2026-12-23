// NOT ORIGINAL - THUG1 PC's answers to its scripts' platform tests (round PLATFORMTESTS, port decision D-157): a fact
// table of THUG.exe, given to every THUG1 translation (Thug1Translator; core TranslatorOptions.platform,
// level_port/platform_tests.ts).
//
// THUG.exe's CFunction table (the name / function pairs around 0x00688A98):
// - IsPS2, IsNGC and IsWIN32 are one function, 0x00526720 `mov al,0` - false (IsWIN32 too: THUG2's answers true);
// - IsXBOX 0x00529020: `mov al,1` - true;
// - GetPlatform 0x00529F30: platform=xbox (0x87D839B8) always;
// - IsPal 0x00529F50: the language setting 0x007CA180 isn't 2 (English; set from the registry's language at
//   0x0057D03D) - THUG2's own IsPal test (0x005A5950).
// THUG1 has no IsPC.

import type { PlatformAnswers } from "thug2-level-converter-core/level_port/platform_tests.ts";

export const THUG1_PLATFORM: PlatformAnswers = {
    IsPS2: false,
    IsNGC: false,
    IsXBOX: true,
    IsWIN32: false,
    GetPlatform: { platform: "xbox" },
    IsPal: "thug2",
};
