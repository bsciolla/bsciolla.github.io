// Saving to localStorage, or anything with getItem, setItem and removeItem. Nothing here throws:
// without storage the game just isn't saved.
import { config } from "./config.js";
import { EMPTY, FLOOR, LADDER, OIL, PLATEAU, createWorld } from "./world.js";
import { createRobot, place, rules } from "./robot.js";
import { createRng } from "./rng.js";
import { FINDS, placeFinds } from "./finds.js";
import { FOLK, placeFolk } from "./folk.js";
import { LAYOUTS } from "./layouts.js";

const KEY = "digger-save";
const VERSION = 2;   // raise it when the saved data changes meaning
const oldRows = [128, 256];   // how deep maps were before
// Raised when there are new places, or new rules: a map saved before gets the places in the parts not
// seen yet.
const CONTENT = 3;
const NEXT = "digger-next";   // the difficulty of the game to be started, when it isn't normal

// The grids of the world, with the values each one may hold.
const grids = {
    rock: value => value === EMPTY || value <= config.rocks.length || value === FLOOR,
    gem: value => value <= config.gems.length,
    fluid: value => value <= OIL,
    hitsDone: () => true,
    revealed: value => value <= 1,
    built: value => value <= (LADDER | PLATEAU),
    crack: value => value <= config.tremor.breaks,
    find: value => value <= FINDS.length,
    folk: value => value <= FOLK.length
};

export function saveGame(storage, world, robot) {
    if (!storage) return;
    try {
        const {
            column, row, facing, money, cargo, upgrades, items, hull, lives, record, zones, waterMs, jetUsed, gripUsed, laserUsed, found, met, lift, difficulty
        } = robot;
        const data = {
            version: VERSION,
            seed: world.seed,
            robot: { column, row, facing, money, cargo, upgrades, items, hull, lives, record, zones, waterMs, jetUsed, gripUsed, laserUsed, found, met, lift, difficulty },
            places: world.places,
            placedTo: world.placedTo,
            content: CONTENT,
            portals: world.portals
        };
        for (const name in grids) data[name] = encode(world[name]);
        storage.setItem(KEY, JSON.stringify(data));
    } catch {
        // Full or forbidden storage: the previous save, if any, stays.
    }
}

// { world, robot } as saved, or null if there is no save that can be used. A map from before maps
// were deepened can't be gone on with, but its robot can: then world is null.
export function loadGame(storage) {
    try {
        const data = JSON.parse(storage?.getItem(KEY) ?? "null");
        if (data?.version !== VERSION || !Number.isFinite(data.seed)) return null;

        const world = createWorld(data.seed);
        if (oldRows.includes(decode(data.rock).length / world.columns)) {
            // What it owns and has earned goes with it; where it had been does not.
            const { column, row } = createRobot();
            const robot = loadRobot({ ...data.robot, column, row, record: 0, zones: 1, lift: 0 }, world);
            return robot && { world: null, robot };
        }
        for (const [name, allowed] of Object.entries(grids)) {
            // Saved before there were any.
            if (["built", "crack", "find", "folk"].includes(name) && data[name] === undefined) continue;
            const values = decode(data[name]);
            if (values.length !== world[name].length || !values.every(allowed)) return null;
            world[name].set(values);
        }
        const places = data.places ?? [];
        if (!places.every(isPlace)) return null;
        world.places = places.map(place => ({ ...place }));
        const { portals = [], placedTo = 0 } = data;
        const isEnd = value => Number.isInteger(value) && value >= 0 && value < world.rock.length;
        if (!portals.every(pair => isEnd(pair?.a) && (pair.b === null || isEnd(pair.b)))) return null;
        if (!Number.isInteger(placedTo) || placedTo < 0) return null;
        world.portals = portals.map(({ a, b }) => ({ a, b }));
        world.placedTo = data.content === CONTENT ? placedTo : 0;
        const robot = loadRobot(data.robot, world);
        if (robot && data.find === undefined) stock(world);
        // A nightmare had a single life before: one begun then gets them all.
        if (robot?.difficulty === "nightmare" && !(data.content >= 3)) robot.lives = rules(robot).lives;
        return robot && { world, robot };
    } catch {
        return null;
    }
}

export function clearSave(storage, difficulty = "normal") {
    try {
        storage?.removeItem(KEY);
        if (difficulty !== "normal") storage?.setItem(NEXT, difficulty);
    } catch {
        // Forbidden storage: there was nothing saved in it.
    }
}

const isDifficulty = name => name === "normal" || Object.hasOwn(config.difficulties, name);

// The difficulty asked for the new game being started. Asking counts once.
export function takeDifficulty(storage) {
    try {
        const asked = storage?.getItem(NEXT);
        storage?.removeItem(NEXT);
        return isDifficulty(asked) ? asked : "normal";
    } catch {
        return "normal";
    }
}

const isPlace = place => LAYOUTS.some(layout => layout.key === place?.key)
    && [place.left, place.top, place.width, place.height].every(value => Number.isInteger(value) && value >= 0);

// A map saved before there were curios and people gets them in the parts not seen yet.
function stock(world) {
    const random = createRng(world.seed ^ 0x5eed);
    const unseen = index => !world.revealed[index];
    placeFolk(world, random, [], unseen);
    placeFinds(world, random, [], unseen);
}

// A new robot carrying over the saved fields, or null if one of them makes no sense.
function loadRobot(saved, world) {
    const isIndex = (value, length) => Number.isInteger(value) && value >= 0 && value < length;
    const isCount = (value, max) => Number.isInteger(value) && value >= 1 && value <= max;
    const isAmount = value => Number.isFinite(value) && value >= 0;
    const {
        column, row, facing, money, cargo, hull, lives, record, zones, waterMs
    } = saved;
    // What is now "hard" was first saved as "nightmare: true".
    const difficulty = saved.difficulty ?? (saved.nightmare ? "hard" : "normal");
    const robot = createRobot(difficulty);
    const items = { ladder: 0, plateau: 0, teleporter: 0, ...saved.items };   // older saves lack some,
    const upgrades = { claws: 0, jetpack: 0, laser: 0, armour: 0, ...saved.upgrades };   // and of these
    const { found = [], met = [], lift = 0 } = saved;
    const isList = (list, length) => Array.isArray(list) && list.every(id => isCount(id, length));

    const valid = isIndex(column, world.columns) && isIndex(row, world.rows)
        && ["up", "down", "left", "right"].includes(facing)
        && Array.isArray(cargo) && cargo.every(gem => isCount(gem, config.gems.length))
        && isAmount(money) && isAmount(waterMs)
        && isCount(lives, rules(robot).lives) && isCount(zones, config.zones.length)
        && isIndex(record, world.rows)
        && isDifficulty(difficulty)
        && isList(found, FINDS.length) && isList(met, FOLK.length) && isIndex(lift, config.lifts.length + 1)
        && Object.keys(robot.upgrades).every(track => isIndex(upgrades[track], config.upgrades[track].length))
        && Object.keys(robot.items).every(kind => isIndex(items[kind], config.items[kind].max + 1))
        // The most the hull holds depends on its level, checked just above.
        && Number.isFinite(hull) && hull > 0 && hull <= config.upgrades.hull[upgrades.hull];
    if (!valid) return null;

    place(robot, column, row);
    Object.assign(robot, {
        facing, money, cargo: [...cargo], hull, lives, record, zones, waterMs,
        ...Object.fromEntries(["jetUsed", "gripUsed", "laserUsed"]
            .map(key => [key, Number.isInteger(saved[key]) && saved[key] >= 0 ? saved[key] : 0])),
        found: [...found], met: [...met], lift
    });
    for (const track in robot.upgrades) robot.upgrades[track] = upgrades[track];
    for (const kind in robot.items) robot.items[kind] = items[kind];
    return robot;
}

// Grids are stored as base64, far shorter than lists of numbers.
function encode(bytes) {
    return btoa(String.fromCharCode(...bytes));
}

function decode(text) {
    return Uint8Array.from(atob(text), char => char.charCodeAt(0));
}
