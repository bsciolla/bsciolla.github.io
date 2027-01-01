import { config } from "./config.js";
import { createRng } from "./rng.js";

export const EMPTY = 0;   // rock ids 1..n are config.rocks[id - 1]
export const FLOOR = 255;
export const SAND = 1;    // values of world.fluid, 0 meaning none; fluids only fill EMPTY rock cells
export const WATER = 2;
export const SLUMP = 3;     // clay that pours: looks like clay, moves like sand
export const OIL = 4;       // petroleum: flows like water, floats on it, and burns
export const isLiquid = fluid => fluid === WATER || fluid === OIL;
export const isGranular = fluid => fluid === SAND || fluid === SLUMP;
export const LADDER = 1;    // bits of world.built: what the player has laid in an open cell
export const PLATEAU = 2;   // a floor along the bottom of the cell, like the base

// ROCK.soil, ROCK.ice...: the id of each rock by its key.
export const ROCK = Object.freeze(Object.fromEntries(config.rocks.map((rock, n) => [rock.key, n + 1])));

// How much of its full density a danger that starts at `from` has at a row: a tenth, then more.
export const ramp = (row, from) => Math.min(1, Math.max(0.1, (row - from) / config.generation.rampRows));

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
        built: new Uint8Array(cells),        // LADDER and PLATEAU bits
        crack: new Uint8Array(cells),        // 0, or the stress of fractured rock
        revealed: new Uint8Array(cells),     // 1 once seen through the fog
        visible: new Uint8Array(cells),      // 1 while in sight; not saved
        find: new Uint8Array(cells),         // 0, or a curio of finds.js
        folk: new Uint8Array(cells),         // 0, or someone of folk.js
        places: [],                          // where the scripted layouts of layouts.js are
        placedTo: 0,                         // the row down to which they have been laid
        portals: [],                         // teleporter pairs, { a, b }: cell indexes, b null until laid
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

// The lift station a cell is in, counted from 1 at the top, or 0.
export function liftAt(column, row) {
    if (column < config.baseFirstColumn || column > config.baseLastColumn) return 0;
    return config.lifts.indexOf(row) + 1;
}

// The row of the station to point to from a cell: one at about its depth, that it isn't in; or null.
export function liftNear(column, row) {
    const near = config.lifts.find(lift => Math.abs(lift - row) <= config.liftPointerRows);
    return near === undefined || liftAt(column, row) ? null : near;
}

// The deep mine a row is in; undefined above them.
export const mineAt = row => config.mines.findLast(mine => row > mine.fromRow);

// How many times over damage counts in the zone a row is in.
export const dangerAt = row => config.zones.findLast(zone => row >= zone.fromRow)?.danger ?? 1;

// Plain rock: what gems, curios and hazards can be put in.
export const PLAIN = new Set(["soil", "clay", "sandstone", "granite", "basalt", "packed", "limestone", "slate",
    "marble", "permafrost", "tarstone", "gneiss", "darkstone",
    "schist", "sandrock", "shale", "conglomerate", "quartzite", "chalk"].map(key => ROCK[key]));

// The settings of the rock in a cell; undefined for an empty cell or the floor.
export function rockAt(world, index) {
    return config.rocks[world.rock[index] - 1];
}

// Whether the robot has to drill the cell to get in. Water is not solid.
export function isSolid(world, index) {
    return world.rock[index] !== EMPTY || isGranular(world.fluid[index]);
}

// Inside the map and not solid: somewhere the robot, or a falling rock, can go.
export function isOpen(world, column, row) {
    return isInside(world, column, row) && !isSolid(world, cellIndex(world, column, row));
}

// "sand" or the rock's key, for a solid cell that isn't the floor.
export function materialAt(world, index) {
    if (world.fluid[index] === SLUMP) return "clay";
    return world.fluid[index] === SAND ? "sand" : rockAt(world, index).key;
}

// Empties a solid cell, rock or sand. The gem, if any, is the caller's business.
export function breakCell(world, index) {
    world.rock[index] = EMPTY;
    world.hitsDone[index] = 0;
    world.crack[index] = 0;
    if (isGranular(world.fluid[index])) world.fluid[index] = 0;
    // A ladder or plateau that ends here carries on into the new room, up to its full length.
    const column = index % world.columns;
    const row = Math.floor(index / world.columns);
    for (const [kind, item] of [[LADDER, "ladder"], [PLATEAU, "plateau"]]) {
        const [dx, dy] = axes[kind];
        let length = 0;
        for (const way of [-1, 1]) {
            for (let n = 1; isBuilt(world, column + n * way * dx, row + n * way * dy, kind); n++) length++;
        }
        if (length) build(world, column, row, kind, config.items[item].length - length);
    }
}

const axes = { [LADDER]: [0, 1], [PLATEAU]: [1, 0] };   // which way each one runs

export function isBuilt(world, column, row, kind) {
    return isInside(world, column, row) && (world.built[cellIndex(world, column, row)] & kind) !== 0;
}

// Lays up to `length` cells of a ladder, or a plateau, from an open cell: by turns one way and the
// other, past what is laid already, until something solid. False if there was nothing new to lay.
export function build(world, column, row, kind, length) {
    if (!isOpen(world, column, row)) return false;
    const [dx, dy] = axes[kind];
    let left = length;
    const lay = (x, y) => {
        world.built[cellIndex(world, x, y)] |= kind;
        left--;
    };
    if (!isBuilt(world, column, row, kind)) lay(column, row);
    let ends = [-1, 1].map(way => ({ way, x: column, y: row }));
    while (left > 0 && ends.length) {
        ends = ends.filter(end => {
            do {
                end.x += end.way * dx;
                end.y += end.way * dy;
            } while (isOpen(world, end.x, end.y) && isBuilt(world, end.x, end.y, kind));
            if (left <= 0 || !isOpen(world, end.x, end.y)) return false;
            lay(end.x, end.y);
            return true;
        });
    }
    return left < length;
}

// One drill hit on a solid cell; true once it breaks. Sand takes a single hit, each rock its own
// fixed number.
export function hitCell(world, index, power = 1) {
    if (!isGranular(world.fluid[index])) {
        world.hitsDone[index] += power;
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
