// Saving to localStorage, or anything with getItem, setItem and removeItem. Nothing here throws:
// without storage the game just isn't saved.
import { config } from "./config.js";
import { EMPTY, FLOOR, LADDER, PLATEAU, SLUMP, createWorld } from "./world.js";
import { createRobot, place } from "./robot.js";
import { createRng } from "./rng.js";
import { FINDS, placeFinds } from "./finds.js";
import { FOLK, placeFolk } from "./folk.js";
import { LAYOUTS } from "./layouts.js";

const KEY = "digger-save";
const VERSION = 2;   // raise it when the saved data changes meaning

// The grids of the world, with the values each one may hold.
const grids = {
    rock: value => value === EMPTY || value <= config.rocks.length || value === FLOOR,
    gem: value => value <= config.gems.length,
    fluid: value => value <= SLUMP,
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
            column, row, facing, money, cargo, upgrades, items, hull, lives, record, zones, waterMs, jetSpent, gripSpent, found, met
        } = robot;
        const data = {
            version: VERSION,
            seed: world.seed,
            robot: { column, row, facing, money, cargo, upgrades, items, hull, lives, record, zones, waterMs, jetSpent, gripSpent, found, met },
            places: world.places
        };
        for (const name in grids) data[name] = encode(world[name]);
        storage.setItem(KEY, JSON.stringify(data));
    } catch {
        // Full or forbidden storage: the previous save, if any, stays.
    }
}

// { world, robot } as saved, or null if there is no save that can be used.
export function loadGame(storage) {
    try {
        const data = JSON.parse(storage?.getItem(KEY) ?? "null");
        if (data?.version !== VERSION || !Number.isFinite(data.seed)) return null;

        const world = createWorld(data.seed);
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
        const robot = loadRobot(data.robot, world);
        if (robot && data.find === undefined) stock(world);
        return robot && { world, robot };
    } catch {
        return null;
    }
}

export function clearSave(storage) {
    try {
        storage?.removeItem(KEY);
    } catch {
        // Forbidden storage: there was nothing saved in it.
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
    const robot = createRobot();
    const items = { ladder: 0, plateau: 0, ...saved.items };   // older saves have neither,
    const upgrades = { claws: 0, jetpack: 0, ...saved.upgrades };   // nor these
    const { found = [], met = [] } = saved;
    const isList = (list, length) => Array.isArray(list) && list.every(id => isCount(id, length));

    const valid = isIndex(column, world.columns) && isIndex(row, world.rows)
        && ["up", "down", "left", "right"].includes(facing)
        && Array.isArray(cargo) && cargo.every(gem => isCount(gem, config.gems.length))
        && isAmount(money) && isAmount(waterMs)
        && isCount(lives, config.lives) && isCount(zones, config.zones.length)
        && isIndex(record, world.rows)
        && isList(found, FINDS.length) && isList(met, FOLK.length)
        && Object.keys(robot.upgrades).every(track => isIndex(upgrades[track], config.upgrades[track].length))
        && Object.keys(robot.items).every(kind => isIndex(items[kind], config.items[kind].max + 1))
        // The most the hull holds depends on its level, checked just above.
        && Number.isFinite(hull) && hull > 0 && hull <= config.upgrades.hull[upgrades.hull];
    if (!valid) return null;

    place(robot, column, row);
    Object.assign(robot, {
        facing, money, cargo: [...cargo], hull, lives, record, zones, waterMs,
        jetSpent: saved.jetSpent === true, gripSpent: saved.gripSpent === true,
        found: [...found], met: [...met]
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
