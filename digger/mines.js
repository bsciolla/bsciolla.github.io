// The deep mines, under the basalt: config.mines, each with its own ground and dangers, met one after
// the other on the way down. Also the lift stations. Part of generate.js: all randomness comes from
// world.random.
import { config } from "./config.js";
import { EMPTY, OIL, PLAIN, ROCK, SAND, WATER, cellIndex, isInside, mineAt } from "./world.js";
import { around, between, cover, growBlob, settle } from "./generate.js";
import { carveVoids } from "./voids.js";

// A small room for a lift station, over plain rock, which nothing else is dug or laid into.
export function digStation(world, plan, keep, row) {
    for (let y = row - 2; y <= row; y++) {
        for (let column = config.baseFirstColumn - 1; column <= config.baseLastColumn + 1; column++) {
            const index = cellIndex(world, column, y);
            world.rock[index] = EMPTY;
            plan.stations.push(index);
        }
    }
    cover(world, keep, config.baseFirstColumn - 1, row - 2, config.baseLastColumn + 1, row, 3);
}

// Fills every row from the first mine down with the ground of the mine it is in, the borders waving.
function layGround(world) {
    const reach = config.generation.borderWave;
    const waves = config.mines.map((_, n) => {
        const phase = world.random() * 7;
        return column => n ? Math.round(Math.sin(column / 6 + phase) * reach) : 0;
    });
    config.mines.forEach(({ rock, fromRow }, n) => {
        for (let column = 0; column < world.columns; column++) {
            for (let row = fromRow + waves[n](column); row < world.rows - 1; row++) {
                const index = cellIndex(world, column, row);
                world.rock[index] = ROCK[rock];
                world.fluid[index] = 0;
                world.crack[index] = 0;
            }
        }
    });
}

// A flat ellipse with a ragged edge somewhere between two rows: its cells, middle row and half height.
export function cave(world, [smallest, largest], top, bottom) {
    const size = between(world, smallest, largest);
    const deep = between(world, 2, 4);
    const wide = Math.max(2, Math.round(size / (Math.PI * deep)));
    const x = between(world, wide + 1, world.columns - 2 - wide);
    const middle = between(world, top + deep, bottom - deep);
    const cells = [];
    for (let dy = -deep; dy <= deep; dy++) {
        for (let dx = -wide; dx <= wide; dx++) {
            if ((dx / (wide + 0.5)) ** 2 + (dy / (deep + 0.5)) ** 2 > 1 - world.random() * 0.25) continue;
            cells.push(cellIndex(world, x + dx, middle + dy));
        }
    }
    return { cells, middle, deep };
}

// Digs one mine, between its rows.
function digMine(world, plan, keep, mine, top, bottom) {
    const random = () => world.random();
    const row = index => Math.floor(index / world.columns);
    const column = index => index % world.columns;
    const inside = index => row(index) >= top && row(index) <= bottom && column(index) > 0
        && column(index) < world.columns - 1 && !keep[index];
    const start = () => cellIndex(world, between(world, 1, world.columns - 2), between(world, top, bottom));
    const solid = index => inside(index) && PLAIN.has(world.rock[index]);
    const open = index => {
        world.rock[index] = EMPTY;
        world.crack[index] = 0;
        plan.deep.push(index);
    };
    // Tries until `count` patches are laid, or it has tried long enough.
    const patches = (count = 0, [smallest, largest], fits, lay) => {
        for (let placed = 0, tries = 0; placed < count && tries < count * 30; tries++) {
            const cells = growBlob(world, start(), between(world, smallest, largest), fits);
            if (cells.length < smallest) continue;
            cells.forEach(lay);
            placed++;
        }
    };

    // Beds of other rock in the ground of the mine, before anything is dug.
    for (const bed of mine.beds) patches(9, [10, 30], solid, index => { world.rock[index] = ROCK[bed]; });

    // Caves: flat ellipses with a ragged edge. Some are flooded to the roof or part way.
    const floors = new Set();
    for (let n = 0; n < mine.caves; n++) {
        const { cells, middle, deep } = cave(world, mine.caveSize, top, bottom);
        const water = random() < (mine.flooded ?? 0);
        const level = middle - between(world, -1, deep);
        for (const index of cells) {
            if (!inside(index)) continue;
            open(index);
            if (water && row(index) >= level) world.fluid[index] = WATER;
            floors.add(index + world.columns);
        }
    }
    // Long drops, two cells wide.
    for (let n = 0; n < (mine.shafts ?? 0); n++) {
        const x = between(world, 1, world.columns - 3);
        const length = between(world, 8, 18);
        const y = between(world, top, bottom - length);
        for (let dy = 0; dy < length; dy++) {
            for (const index of [cellIndex(world, x, y + dy), cellIndex(world, x + 1, y + dy)]) {
                if (inside(index)) open(index);
            }
        }
    }
    // Cracks, chasms and the rest, some holding what the mine runs with.
    plan.deep.push(...carveVoids(world, keep, mine.voids ?? {}, top, bottom,
        { liquid: mine.oil ? OIL : WATER, frozen: Boolean(mine.iceFloors) }));
    if (mine.iceFloors) {
        // A skin of ice over the standing water.
        for (let index = top * world.columns; index < (bottom + 1) * world.columns; index++) {
            if (inside(index) && world.rock[index] === EMPTY && !world.fluid[index]
                && world.fluid[index + world.columns] === WATER && random() < 0.8) world.rock[index] = ROCK.thinice;
        }
        for (const index of floors) if (solid(index) && !world.fluid[index - world.columns]) world.rock[index] = ROCK.ice;
    }

    const lay = rock => index => { world.rock[index] = ROCK[rock]; };
    patches(mine.ice, [3, 8], solid, lay("ice"));
    patches(mine.hot, [3, 8], index => solid(index) && around(world, index, true).every(other => !world.fluid[other]), lay("hot"));
    patches(mine.gas, [3, 8], index => solid(index), lay("gas"));
    patches(mine.crumbly, [2, 6], solid, lay("crumbly"));

    // Closed pockets: no cave, nor hot rock, touches one.
    const shut = index => solid(index) && around(world, index, true)
        .every(other => world.rock[other] !== EMPTY && world.rock[other] !== ROCK.hot);
    const pour = fluid => index => {
        open(index);
        world.fluid[index] = fluid;
    };
    patches(mine.water, [6, 18], shut, pour(WATER));
    patches(mine.sand, [5, 15], shut, pour(SAND));
    patches(mine.oil, [5, 16], shut, pour(OIL));

    // Rubble hangs over open air; boulders sit beside it.
    const air = index => world.rock[index] === EMPTY && !world.fluid[index];
    const spots = [];
    for (let index = top * world.columns; index < (bottom + 1) * world.columns; index++) {
        if (solid(index) && [index + world.columns, index - 1, index + 1].some(air)) spots.push(index);
    }
    const take = (count, rock, fits) => {
        for (let n = 0; n < (count ?? 0); n++) {
            const from = spots.filter(index => PLAIN.has(world.rock[index]) && fits(index));
            if (!from.length) return;
            world.rock[from[between(world, 0, from.length - 1)]] = ROCK[rock];
        }
    };
    patches(mine.rubble, [2, 5], index => solid(index) && air(index + world.columns), lay("rubble"));
    take(mine.boulders, "boulder", () => true);

    // Icicles hang from whatever roofs the air.
    const roofed = [];
    for (let index = top * world.columns; index < (bottom + 1) * world.columns; index++) {
        if (inside(index) && air(index) && solid(index - world.columns)) roofed.push(index);
    }
    for (let n = 0; n < (mine.icicles ?? 0) && roofed.length; n++) {
        const [index] = roofed.splice(between(world, 0, roofed.length - 1), 1);
        world.rock[index] = ROCK.icicle;
    }

    // Fractured rock, in flat patches.
    patches(mine.fractures, [3, 10], index => solid(index) && !world.crack[index], index => { world.crack[index] = 1; });
}

export function digMines(world, plan, keep) {
    plan.deep = [];
    layGround(world);
    for (const row of config.lifts) {
        if (row > config.mines[0].fromRow && isInside(world, 0, row)) digStation(world, plan, keep, row);
    }
    config.mines.forEach((mine, n) => {
        const top = mine.fromRow + config.generation.borderWave + 1;
        const next = config.mines[n + 1]?.fromRow ?? world.rows - 1;
        digMine(world, plan, keep, mine, top, next - config.generation.borderWave - 1);
    });
    settle(world);
    // Petroleum may have run up to hot rock, laid before it moved: that rock is cold.
    world.fluid.forEach((fluid, index) => {
        if (fluid !== OIL) return;
        for (const near of around(world, index)) {
            if (world.rock[near] === ROCK.hot) world.rock[near] = ROCK[mineAt(Math.floor(near / world.columns))?.rock ?? "basalt"];
        }
    });
}
