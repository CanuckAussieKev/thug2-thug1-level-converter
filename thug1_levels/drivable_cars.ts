// NOT ORIGINAL - THUG1's drivable cars in free skate (PC-THUG1-22, round BATCH11 - the user's decision 2026-12-13:
// every drivable car is drivable, as a completed THUG1 save gives; once THUG1's career is ported, free skate follows its
// progress).
//
// THUG1 makes a car drivable with its trigger script: `SetupDrivableCar id=<the car> control_type=... restart_node=...
// exit_node=...` (scripts\game\misc\car_scripts.qb). Most cars are made only once a goal is won: the level's start
// script runs a creator whose `if GoalManager_HasWonGoal name=<goal>` (or a condition with it among others: New Jersey's
// `(... Race6) or (<currentchapter> > 0) ...`, Manhattan's `(... Race) or (... Gaps3)`) encloses the car's Create -
// directly, through a helper given its name (Moscow's RU_safecreate name=TRG_G_parkedcar) or through a script that does
// (San Diego's SD_CreateVehicles -> SD_Create_Driveable). THUG2's goal manager has none of THUG1's goals, so the
// condition was false and the car absent (and THUG1's driving scripts were callable only for Vancouver's limo, a list).
//
// The rule, from THUG1's data alone: a drivable car is a node whose TriggerScript reaches SetupDrivableCar; the goals
// that unlock it are the GoalManager_HasWonGoal goals (not negated) of the ifs enclosing a statement that creates it.
// Those goals count as won in free skate (thug1_port.Thug1Translator.condition) and the level's scripts may call THUG1's
// driving scripts.

import { checksum, Name, type QbValue, Struct } from "thug2-level-converter-core/level_port/qb.ts";
import { argsOf, EOL, type Source, statements, type Tok } from "thug2-level-converter-core/level_port/script_port.ts";

const SETUP = checksum("SetupDrivableCar");
const CREATE = checksum("Create");
const HAS_WON = checksum("GoalManager_HasWonGoal");
const NAME = checksum("name");
const NOT = 0x39;
const PARAM = 0x2d;
const IF = 0x25;
const ELSE = 0x26;
const ENDIF = 0x28;

export interface CarUnlocks {
    cars: number[]; // the drivable cars' node names
    goals: Set<number>; // the goals whose win makes one
    scripts: Set<number>; // the scripts on a car's way: those that create one or make it drivable, and their callers
}

// Every script of the sources by name (the first source defining a name wins: the level's before the shared).
function scriptsOf(sources: readonly Source[]): Map<number, Tok[]> {
    const out = new Map<number, Tok[]>();
    for (const s of sources) for (const [name, body] of s.scripts) if (!out.has(name)) out.set(name, body);
    return out;
}

const contentOf = (st: readonly Tok[]): Tok[] => st.filter((t) => !EOL.includes(t.t));

// Whether the script (or one it calls) has a statement of `command`.
function reaches(
    script: number,
    command: number,
    scripts: ReadonlyMap<number, Tok[]>,
    seen = new Set<number>(),
): boolean {
    if (seen.has(script)) return false;
    seen.add(script);
    const body = scripts.get(script);
    if (body === undefined) return false;
    for (const st of statements(body)) {
        for (const t of contentOf(st)) {
            const name = t.name();
            if (name === null) continue;
            if (name === command) return true;
            if (name !== script && scripts.has(name) && reaches(name, command, scripts, seen)) return true;
        }
    }
    return false;
}

// The `GoalManager_HasWonGoal name=<goal>` goals of a condition, not negated.
export function wonGoalsIn(cond: readonly Tok[]): number[] {
    const content = contentOf(cond);
    const out: number[] = [];
    content.forEach((t, k) => {
        if (t.name() !== HAS_WON) return;
        const [key, equals, goal] = [content[k + 1], content[k + 2], content[k + 3]];
        if (key?.name() !== NAME || equals?.t !== 0x07 || goal?.name() == null) return;
        // (a `not` right before it, past any opening parenthesis: the goal not won)
        let j = k - 1;
        while (j >= 0 && content[j]!.t === 0x0e) j -= 1;
        if (j >= 0 && content[j]!.t === NOT) return;
        out.push(goal.name()!);
    });
    return out;
}

// The cars a statement creates (its content, line ends left out).
function creation(
    scripts: ReadonlyMap<number, Tok[]>,
    isCar: ReadonlySet<number>,
): (content: readonly Tok[]) => number[] {
    // (a script that creates the object it's given: `Create name=<name>`)
    const createsParam = (script: number): boolean =>
        statements(scripts.get(script) ?? []).some((st) => {
            const c = contentOf(st);
            return (
                c[0]?.name() === CREATE && argsOf(c.slice(1)).some(([key, value]) => key === NAME && value.t === PARAM)
            );
        });
    // The cars a statement creates: a Create of one, a call naming one of a script that creates what it's given, or a
    // call of a script that creates one itself.
    const created = new Map<number, Set<number>>();
    const createdBy = (script: number): Set<number> => {
        const known = created.get(script);
        if (known !== undefined) return known;
        const out = new Set<number>();
        created.set(script, out); // (a recursive call creates nothing more)
        for (const st of statements(scripts.get(script) ?? []))
            for (const car of statementCreates(contentOf(st))) out.add(car);
        return out;
    };
    const statementCreates = (content: readonly Tok[]): number[] => {
        const head = content[0]?.name();
        if (head == null) return [];
        const named = argsOf(content.slice(1)).flatMap(([key, value]) =>
            key === NAME && value.name() !== null && isCar.has(value.name()!) ? [value.name()!] : [],
        );
        if (head === CREATE) return named;
        if (!scripts.has(head)) return [];
        return [...(createsParam(head) ? named : []), ...createdBy(head)];
    };
    return statementCreates;
}

export function carUnlocks(array: readonly QbValue[], sources: readonly Source[]): CarUnlocks {
    const scripts = scriptsOf(sources);
    const cars: number[] = [];
    for (const node of array) {
        if (!(node instanceof Struct)) continue;
        const name = node.get("Name");
        const trigger = node.get("TriggerScript");
        if (name instanceof Name && trigger instanceof Name && reaches(trigger.value, SETUP, scripts))
            cars.push(name.value);
    }
    const isCar = new Set(cars);
    const goals = new Set<number>();
    if (!cars.length) return { cars, goals, scripts: new Set() };
    const statementCreates = creation(scripts, isCar);
    // The ifs enclosing each creating statement: their won goals unlock the car.
    const way = new Set<number>(); // (the scripts with a statement creating a car or making one drivable)
    for (const [script, body] of scripts) {
        const open: number[][] = [];
        for (const st of statements(body)) {
            const content = contentOf(st);
            const head = content[0];
            if (head === undefined) continue;
            if (head.t === IF) open.push(wonGoalsIn(content.slice(1)));
            else if (head.t === ELSE) open.splice(-1, 1, []);
            else if (head.t === ENDIF) open.pop();
            else if (statementCreates(content).length) {
                way.add(script);
                if (scripts.has(head.name() ?? 0)) way.add(head.name()!); // (the helper given its name too)
                for (const g of open.flat()) goals.add(g);
            } else if (
                head.name() === SETUP &&
                argsOf(content.slice(1)).some(([, value]) => value.name() !== null && isCar.has(value.name()!))
            )
                way.add(script);
        }
    }
    // (and every script that names one of those - calls or spawns it -, up to the level's start and the trigger scripts)
    const reachesWay = new Map<number, boolean>();
    const onWay = (script: number): boolean => {
        const known = reachesWay.get(script);
        if (known !== undefined) return known;
        reachesWay.set(script, false); // (a cycle adds nothing)
        const found =
            way.has(script) ||
            statements(scripts.get(script) ?? []).some((st) =>
                contentOf(st).some((t) => {
                    const name = t.name();
                    return name !== null && name !== script && scripts.has(name) && onWay(name);
                }),
            );
        reachesWay.set(script, found);
        return found;
    };
    return { cars, goals, scripts: new Set([...scripts.keys()].filter(onWay)) };
}

// The cars the given scripts create, following every script they name (call, spawn, run on an object): the level's start
// scripts on the converted level - to report a car whose way something cut.
export function carsCreatedFrom(
    cars: readonly number[],
    starts: readonly number[],
    sources: readonly Source[],
): Set<number> {
    const scripts = scriptsOf(sources);
    const statementCreates = creation(scripts, new Set(cars));
    const out = new Set<number>();
    const seen = new Set<number>();
    const todo = [...starts];
    while (todo.length) {
        const script = todo.pop()!;
        if (seen.has(script) || !scripts.has(script)) continue;
        seen.add(script);
        for (const st of statements(scripts.get(script)!)) {
            const content = contentOf(st);
            for (const car of statementCreates(content)) out.add(car);
            for (const t of content) if (t.name() !== null && scripts.has(t.name()!)) todo.push(t.name()!);
        }
    }
    return out;
}

// (round BATCH12) The scripts that create each car, called from the given start scripts' way: for a car, the outermost
// script a statement on that way calls that creates it (RU_Goals -> RU_CreateParkedCar for Moscow's Lada) - to call it
// again where an edit kept for network games (THUGPRO's goals_script, TP-73) cut the way. A car created by a Create
// written in a start script itself (no script to call) has none.
export function carCreators(
    cars: readonly number[],
    starts: readonly number[],
    sources: readonly Source[],
): Map<number, number[]> {
    const scripts = scriptsOf(sources);
    const statementCreates = creation(scripts, new Set(cars));
    const out = new Map<number, number[]>();
    const seen = new Set<number>();
    const todo = [...starts];
    while (todo.length) {
        const script = todo.pop()!;
        if (seen.has(script) || !scripts.has(script)) continue;
        seen.add(script);
        for (const st of statements(scripts.get(script)!)) {
            const content = contentOf(st);
            const head = content[0]?.name();
            const made = statementCreates(content);
            if (head != null && scripts.has(head) && made.length) {
                for (const car of made) {
                    const list = out.get(car) ?? [];
                    if (!list.includes(head)) list.push(head);
                    out.set(car, list);
                }
                continue;
            }
            for (const t of content) if (t.name() !== null && scripts.has(t.name()!)) todo.push(t.name()!);
        }
    }
    return out;
}
