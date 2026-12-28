// Saving to localStorage, or anything with getItem, setItem and removeItem. Nothing here throws:
// without storage the game just isn't saved.
import { config } from "./config.js";
import { EMPTY, FLOOR, WATER, createWorld } from "./world.js";
import { createRobot } from "./robot.js";

const KEY = "digger-save";
const VERSION = 1;   // raise it when the saved data changes meaning

// The grids of the world, with the values each one may hold.
const grids = {
    rock: value => value === EMPTY || value <= config.rocks.length || value === FLOOR,
    gem: value => value <= config.gems.length,
    fluid: value => value <= WATER,
    hitsNeeded: () => true,
    hitsDone: () => true,
    revealed: value => value <= 1
};

export function saveGame(storage, world, robot) {
    if (!storage) return;
    try {
        const { column, row, facing, cargo, money, upgrades, waterMs } = robot;
        const data = {
            version: VERSION,
            seed: world.seed,
            robot: { column, row, facing, cargo, money, upgrades, waterMs }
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
            const values = decode(data[name]);
            if (values.length !== world[name].length || !values.every(allowed)) return null;
            world[name].set(values);
        }
        const robot = loadRobot(data.robot, world);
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

// A new robot carrying over the saved fields, or null if one of them makes no sense.
function loadRobot(saved, world) {
    const isIndex = (value, length) => Number.isInteger(value) && value >= 0 && value < length;
    const isAmount = value => Number.isFinite(value) && value >= 0;
    const { column, row, facing, cargo, money, upgrades, waterMs } = saved;
    const robot = createRobot();

    const valid = isIndex(column, world.columns) && isIndex(row, world.rows)
        && ["up", "down", "left", "right"].includes(facing)
        && Array.isArray(cargo) && cargo.every(gem => Number.isInteger(gem) && gem >= 1 && gem <= config.gems.length)
        && isAmount(money) && isAmount(waterMs)
        && Object.keys(robot.upgrades).every(track => isIndex(upgrades[track], config.upgrades[track].length));
    if (!valid) return null;

    Object.assign(robot, { column, row, facing, cargo: [...cargo], money, waterMs });
    for (const track in robot.upgrades) robot.upgrades[track] = upgrades[track];
    return robot;
}

// Grids are stored as base64, far shorter than lists of numbers.
function encode(bytes) {
    return btoa(String.fromCharCode(...bytes));
}

function decode(text) {
    return Uint8Array.from(atob(text), char => char.charCodeAt(0));
}
