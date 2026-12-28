import { config } from "./config.js";
import { createRng, rollHits } from "./rng.js";

export const EMPTY = 0;   // rock ids 1..n are config.rocks[id - 1]
export const FLOOR = 255;
export const SAND = 1;    // values of world.fluid, 0 meaning none; fluids only fill EMPTY rock cells
export const WATER = 2;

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
        hitsNeeded: new Uint8Array(cells),   // 0 until the cell is first hit
        hitsDone: new Uint8Array(cells),
        revealed: new Uint8Array(cells),     // 1 once seen through the fog
        random: createRng(seed)
    };
    world.rock.fill(1, columns, cells - columns);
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

// Whether the robot has to drill the cell to get in. Water is not solid.
export function isSolid(world, index) {
    return world.rock[index] !== EMPTY || world.fluid[index] === SAND;
}

// "sand" or the rock's key, for a solid cell that isn't the floor.
export function materialAt(world, index) {
    return world.fluid[index] === SAND ? "sand" : config.rocks[world.rock[index] - 1].key;
}

// One drill hit on a solid cell; true once it breaks. Sand takes a single hit. For rock, the number
// of hits is drawn on the first one and stays with the cell.
export function hitCell(world, index) {
    if (world.fluid[index] === SAND) {
        world.fluid[index] = 0;
        return true;
    }
    if (!world.hitsNeeded[index]) {
        world.hitsNeeded[index] = rollHits(config.rocks[world.rock[index] - 1].hardness, world.random);
    }
    world.hitsDone[index]++;
    if (world.hitsDone[index] < world.hitsNeeded[index]) return false;
    world.rock[index] = EMPTY;
    return true;
}

// How worn a rock looks, from 0 towards 1. It depends on the rock's hardness only, never on the
// draw, so it doesn't give away when the rock will break.
export function damage(world, index) {
    const rock = world.rock[index];
    if (rock === EMPTY || rock === FLOOR) return 0;
    return 1 - Math.exp(-world.hitsDone[index] / config.rocks[rock - 1].hardness);
}
