import { config } from "./config.js";
import { createRng } from "./rng.js";

export const EMPTY = 0;   // rock ids 1..n are config.rocks[id - 1]
export const FLOOR = 255;
export const SAND = 1;    // values of world.fluid, 0 meaning none; fluids only fill EMPTY rock cells
export const WATER = 2;

// ROCK.soil, ROCK.ice...: the id of each rock by its key.
export const ROCK = Object.freeze(Object.fromEntries(config.rocks.map((rock, n) => [rock.key, n + 1])));

// A blank world: open sky, soil all the way down, the floor. generate.js makes the real maps.
export function createWorld(seed) {
    const { columns, rows } = config;
    const cells = columns * rows;
    const world = {
        seed,
        columns,
        rows,
        rock: new Uint8Array(cells),
        gem: new Uint8Array(cells),          // 0, or gem ids 1..n for config.gems[id - 1]
        fluid: new Uint8Array(cells),
        hitsDone: new Uint8Array(cells),
        revealed: new Uint8Array(cells),     // 1 once seen through the fog
        visible: new Uint8Array(cells),      // 1 while in sight; not saved
        random: createRng(seed)
    };
    world.rock.fill(ROCK.soil, columns, cells - columns);
    world.rock.fill(FLOOR, cells - columns);
    return world;
}

export function cellIndex(world, column, row) {
    return row * world.columns + column;
}

export function isInside(world, column, row) {
    return column >= 0 && column < world.columns && row >= 0 && row < world.rows;
}

export function isBase(column, row) {
    return row === 0 && column >= config.baseFirstColumn && column <= config.baseLastColumn;
}

// The settings of the rock in a cell; undefined for an empty cell or the floor.
export function rockAt(world, index) {
    return config.rocks[world.rock[index] - 1];
}

// Whether the robot has to drill the cell to get in. Water is not solid.
export function isSolid(world, index) {
    return world.rock[index] !== EMPTY || world.fluid[index] === SAND;
}

// Inside the map and not solid: somewhere the robot, or a falling rock, can go.
export function isOpen(world, column, row) {
    return isInside(world, column, row) && !isSolid(world, cellIndex(world, column, row));
}

// "sand" or the rock's key, for a solid cell that isn't the floor.
export function materialAt(world, index) {
    return world.fluid[index] === SAND ? "sand" : rockAt(world, index).key;
}

// Empties a solid cell, rock or sand. The gem, if any, is the caller's business.
export function breakCell(world, index) {
    world.rock[index] = EMPTY;
    world.hitsDone[index] = 0;
    if (world.fluid[index] === SAND) world.fluid[index] = 0;
}

// One drill hit on a solid cell; true once it breaks. Sand takes a single hit, each rock its own
// fixed number.
export function hitCell(world, index) {
    if (world.fluid[index] !== SAND) {
        world.hitsDone[index]++;
        if (world.hitsDone[index] < rockAt(world, index).hits) return false;
    }
    breakCell(world, index);
    return true;
}

// The share of its hits a rock has taken, from 0 towards 1.
export function damage(world, index) {
    const rock = rockAt(world, index);
    return rock ? world.hitsDone[index] / rock.hits : 0;
}
