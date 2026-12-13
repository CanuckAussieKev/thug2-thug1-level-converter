// NOT ORIGINAL - drivable_cars.ts (round BATCH11): the cars THUG1 makes drivable and the goals that unlock them, on
// scripts shaped as THUG1's (levels\ny\ny_scripts.qb NY_Create_DriveableCar, levels\ru\ru_scripts.qb RU_CreateParkedCar
// / RU_safecreate, levels\sd\sd_scripts.qb SD_CreateVehicles / SD_Create_Driveable).

import assert from "node:assert/strict";
import { test } from "node:test";
import { checksum, Name, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { nameTok, type Source, Tok } from "thug2-level-converter-core/level_port/script_port.ts";
import { carUnlocks, wonGoalsIn } from "./drivable_cars.ts";

const n = (text: string): Tok => nameTok(checksum(text), 0);
const t = (type: number): Tok => new Tok(type, Buffer.alloc(0), 0);
const EQ = t(0x07);
const EOL = t(0x01);
const IF = t(0x25);
const ELSE = t(0x26);
const ENDIF = t(0x28);
const NOT = t(0x39);
const OPEN = t(0x0e);
const CLOSE = t(0x0f);
const OR = t(0x33);
const PARAM = t(0x2d);
const won = (goal: string): Tok[] => [n("GoalManager_HasWonGoal"), n("name"), EQ, n(goal)];
// A script body: its default-parameters line (empty) and its lines.
const body = (...lines: Tok[][]): Tok[] => [EOL, ...lines.flatMap((l) => [...l, EOL])];
const source = (scripts: Record<string, Tok[]>): Source =>
    ({ scripts: new Map(Object.entries(scripts).map(([k, v]) => [checksum(k), v])) }) as unknown as Source;
const node = (name: string, trigger: string): Struct =>
    new Struct([
        [new Name(checksum("Name")), new Name(checksum(name))],
        [new Name(checksum("TriggerScript")), new Name(checksum(trigger))],
    ]);

test("wonGoalsIn: the HasWonGoal goals of a condition, in an expression too, not the negated ones", () => {
    assert.deepEqual(wonGoalsIn(won("A")), [checksum("A")]);
    assert.deepEqual(wonGoalsIn([OPEN, ...won("A"), CLOSE, OR, OPEN, ...won("B"), CLOSE]), [
        checksum("A"),
        checksum("B"),
    ]);
    assert.deepEqual(wonGoalsIn([NOT, ...won("A")]), []);
    assert.deepEqual(wonGoalsIn([NOT, OPEN, ...won("A"), CLOSE]), []);
});

test("carUnlocks: a car is a node whose trigger reaches SetupDrivableCar; the goals around its creation unlock it", () => {
    const level = source({
        CarScript: body([n("Driveable_Car")]),
        Driveable_Car: body([n("SetupDrivableCar"), n("id"), EQ, n("Car")]),
        LadaScript: body([n("SetupDrivableCar"), n("id"), EQ, n("Lada")]),
        KartScript: body([n("SetupDrivableCar"), n("id"), EQ, n("Kart")]),
        // (a Create in the if: Manhattan's)
        Create_Car: body(
            [IF, OPEN, ...won("Race"), CLOSE, OR, OPEN, ...won("Gaps3"), CLOSE],
            [IF, NOT, n("IsAlive"), n("name"), EQ, n("Car")],
            [n("create"), n("name"), EQ, n("Car")],
            [ENDIF],
            [ENDIF],
            // (a kill names the car too: no creation)
            [IF, ...won("NotThis")],
            [n("kill"), n("name"), EQ, n("Car")],
            [ENDIF],
        ),
        // (a helper given the car's name: Moscow's)
        safecreate: body([n("create"), n("name"), EQ, PARAM, n("name")]),
        Create_Lada: body([IF, ...won("Race6")], [n("safecreate"), n("name"), EQ, n("Lada")], [ENDIF]),
        // (a script that creates it, called in the if: San Diego's) - its else branch unlocks nothing
        Create_Kart: body([n("create"), n("name"), EQ, n("Kart")]),
        Vehicles: body([IF, ...won("KartRace")], [n("Create_Kart")], [ELSE], [n("Create_Kart")], [ENDIF]),
        NotWon: body([IF, NOT, ...won("Negated")], [n("Create_Kart")], [ENDIF]),
    });
    const array = [
        node("Car", "CarScript"),
        node("Lada", "LadaScript"),
        node("Kart", "KartScript"),
        node("Bus", "BusScript"),
    ];
    const u = carUnlocks(array, [level]);
    assert.deepEqual(u.cars, ["Car", "Lada", "Kart"].map(checksum));
    assert.deepEqual([...u.goals].sort(), ["Race", "Gaps3", "Race6", "KartRace"].map(checksum).sort());
    // (the scripts on the cars' way: THUGPRO's forms of them that cut it are taken back - thug1_levels.ts keepsTheWay)
    const way = ["CarScript", "Driveable_Car", "LadaScript", "KartScript", "Create_Car", "safecreate", "Create_Lada"];
    assert.deepEqual([...u.scripts].sort(), [...way, "Create_Kart", "Vehicles", "NotWon"].map(checksum).sort());
    assert.deepEqual(carUnlocks([node("Bus", "BusScript")], [level]), {
        cars: [],
        goals: new Set(),
        scripts: new Set(),
    });
});
