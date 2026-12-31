// Makes the map of a seed. All randomness comes from world.random, so the same seed gives the same map.
import { config } from "./config.js";
import { EMPTY, OIL, PLAIN as plain, ROCK, SAND, SLUMP, WATER, cellIndex, createWorld, isInside, ramp } from "./world.js";
import { cave, digMines, digStation } from "./mines.js";
import { createFluids, stepFluids, wakeAll } from "./fluids.js";
import { placeFinds } from "./finds.js";
import { placeFolk } from "./folk.js";
import { carveVoids } from "./voids.js";

const waveSpacing = 10;     // columns between the random heights a layer border passes through
const maxDrop = config.upgrades.shocks[0];   // the deepest open drop above deepDropFromRow
const firstCaveSize = [20, 30];
const poolShare = 0.3;      // chambers that get water
const pileShare = 0.15;     // chambers that get sand
const rubbleCeilings = 44;  // patches of rubble in cave ceilings,
const rubblePockets = 16;    // and over pockets
const icePatches = 28;
const quietReach = 5;       // no other hazard this close to the first example of each

// The rows above the deep mines, which are made their own way.
const upperRows = config.mines[0].fromRow + 1;

export function generateWorld(seed) {
    const full = createWorld(seed);
    const world = { ...full, rows: upperRows };   // the same grids, seen only down to there
    const plan = { chambers: [], shafts: [], pockets: [], slumps: [], vaults: [], stations: [], caverns: [] };   // what gets dug
    const keep = baseGround(world);   // 1 in the cells that caves, pockets and hazards leave alone
    layLayers(world);
    layLenses(world);
    layGranite(world);
    buildVaults(world, plan, keep);
    for (const row of config.lifts) if (row < upperRows) digStation(world, plan, keep, row);
    digChambers(world, plan, keep);
    digShafts(world, plan, keep);
    fillCaves(world, plan);
    digCaverns(world, plan, keep);
    digPockets(world, plan, keep);
    pourClay(world, plan, keep);
    digVoids(world, plan, keep);
    layHazards(world, plan, keep);
    layBoulders(world, keep);
    layFractures(world, keep);
    digOil(world, plan, keep);
    // Gems last, so that they only land in rock that stays.
    scatterGems(world, plan, fillVaults(world, plan), gem => gem.fromRow < upperRows);
    digMines(full, plan, keep);
    scatterGems(full, plan, config.gems.map(() => 0), gem => gem.fromRow >= upperRows);
    const free = index => !keep[index];
    plan.niches = placeFolk(full, full.random, [], free);
    placeFinds(full, full.random, [], free);
    full.layout = plan;   // for the tests; the game doesn't use it, and it isn't saved
    return full;
}

// A whole number from `low` to `high`, both included.
export function between(world, low, high) {
    return low + Math.floor(world.random() * (high - low + 1));
}

function pick(world, list) {
    return list[between(world, 0, list.length - 1)];
}

function shuffle(world, list) {
    for (let i = list.length - 1; i > 0; i--) {
        const j = between(world, 0, i);
        [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
}

function randomCell(world, fromRow, toRow) {
    const column = between(world, 0, world.columns - 1);
    return cellIndex(world, column, between(world, fromRow, toRow));
}

function columnOf(world, index) {
    return index % world.columns;
}

function rowOf(world, index) {
    return Math.floor(index / world.columns);
}

// The neighbours of a cell that are on the map: 4 of them, or 8 with the diagonals.
export function around(world, index, diagonals = false) {
    const column = columnOf(world, index);
    const row = rowOf(world, index);
    const cells = [];
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            if (!dx && !dy || dx && dy && !diagonals) continue;
            if (isInside(world, column + dx, row + dy)) cells.push(cellIndex(world, column + dx, row + dy));
        }
    }
    return cells;
}

// Sets `mask` in the rectangle and `margin` cells around it.
export function cover(world, mask, left, top, right, bottom, margin) {
    for (let row = top - margin; row <= bottom + margin; row++) {
        for (let column = left - margin; column <= right + margin; column++) {
            if (isInside(world, column, row)) mask[cellIndex(world, column, row)] = 1;
        }
    }
}

// The ground right under the base stays solid and free of danger.
function baseGround(world) {
    const reach = config.generation.baseClearance;
    const keep = new Uint8Array(world.rock.length);
    cover(world, keep, config.baseFirstColumn, 0, config.baseLastColumn, 0, reach);
    return keep;
}

// Up to `size` connected cells, grown at random from `start` through cells that `fits` accepts.
// None if `start` itself doesn't fit.
export function growBlob(world, start, size, fits, diagonals = false) {
    if (!fits(start)) return [];
    const cells = [start];
    while (cells.length < size) {
        const next = cells.flatMap(index => around(world, index, diagonals))
            .filter(index => !cells.includes(index) && fits(index));
        if (!next.length) break;
        cells.push(pick(world, next));
    }
    return cells;
}

// A row offset for each column, easing from one random height to the next.
function wavyLine(world) {
    const reach = config.generation.borderWave;
    const heights = Array.from({ length: Math.ceil(world.columns / waveSpacing) + 1 },
        () => (world.random() * 2 - 1) * reach);
    return Array.from({ length: world.columns }, (_, column) => {
        const i = Math.floor(column / waveSpacing);
        const t = column / waveSpacing - i;
        return Math.round(heights[i] + (heights[i + 1] - heights[i]) * t * t * (3 - 2 * t));
    });
}

// Each layer below the soil covers everything from its wavy top down to the floor, over the one before.
function layLayers(world) {
    config.rocks.forEach((rock, i) => {
        if (rock.deep || !(rock.fromRow > 1)) return;   // soil is there already; some have no rows
        const wave = wavyLine(world);
        for (let column = 0; column < world.columns; column++) {
            for (let row = rock.fromRow + wave[column]; row < world.rows - 1; row++) {
                world.rock[cellIndex(world, column, row)] = i + 1;
            }
        }
    });
}

// Flat ellipses, wholly within the rows of their kind.
function layLenses(world) {
    for (const { rock, count, rows: [top, bottom], halfWidth, halfHeight } of [...config.generation.lenses, ...config.generation.mix]) {
        for (let n = 0; n < count; n++) {
            const across = between(world, ...halfWidth);
            const down = between(world, ...halfHeight);
            const column = between(world, across, world.columns - 1 - across);
            const row = between(world, top + down, bottom - down);
            for (let dy = -down; dy <= down; dy++) {
                for (let dx = -across; dx <= across; dx++) {
                    if ((dx / (across + 0.5)) ** 2 + (dy / (down + 0.5)) ** 2 > 1) continue;
                    world.rock[cellIndex(world, column + dx, row + dy)] = ROCK[rock];
                }
            }
        }
    }
}

// Boulders never share a side, so none grows past its size.
function layGranite(world) {
    const { graniteBoulders, graniteSize: [smallest, largest], graniteFromRow } = config.generation;
    const bottom = world.rows - 2;
    const fits = index => {
        const row = rowOf(world, index);
        return row >= graniteFromRow && row <= bottom && world.rock[index] !== ROCK.granite
            && around(world, index).every(other => world.rock[other] !== ROCK.granite);
    };

    let placed = 0;
    while (placed < graniteBoulders) {
        // The square root makes boulders more frequent the deeper you go.
        const row = graniteFromRow + Math.floor(Math.sqrt(world.random()) * (bottom - graniteFromRow + 1));
        const start = cellIndex(world, between(world, 0, world.columns - 1), row);
        const cells = growBlob(world, start, between(world, smallest, largest), fits);
        if (cells.length < smallest) continue;
        for (const index of cells) world.rock[index] = ROCK.granite;
        placed++;
    }
}

// Treasure rooms walled all round with obsidian: some air over a floor of plain rock, which
// fillVaults studs with gems. The first one is the shallowest, a few rows above all the others.
function buildVaults(world, plan, keep) {
    const { vaults: [fewest, most], vaultRows: [highest, lowest], vaultGems: [low, high] } = config.generation;
    const count = between(world, fewest, most);
    while (plan.vaults.length < count) {
        const gems = between(world, low, high);
        const width = Math.max(gems, 3) + 2;   // walls included, as is the height
        const height = between(world, 4, 5);
        const first = !plan.vaults.length;
        const top = first
            ? between(world, highest, highest + 3)
            : between(world, plan.vaults[0].top + 6, lowest - height + 1);
        const left = between(world, 1, world.columns - 1 - width);
        const right = left + width - 1;
        const bottom = top + height - 1;
        const crowded = plan.vaults.some(other => left <= other.right + 3 && right >= other.left - 3
            && top <= other.bottom + 3 && bottom >= other.top - 3);
        if (crowded) continue;

        for (let row = top; row <= bottom; row++) {
            for (let column = left; column <= right; column++) {
                const index = cellIndex(world, column, row);
                if (row === top || row === bottom || column === left || column === right) {
                    world.rock[index] = ROCK.obsidian;
                } else if (row < bottom - 1) {
                    world.rock[index] = EMPTY;
                }
            }
        }
        cover(world, keep, left, top, right, bottom, 1);
        plan.vaults.push({ left, top, right, bottom, gems });
    }
}

// Smooth noise in [0, 1) for every cell: random values a few cells apart, eased between.
function noiseField(world, spacing = 3) {
    const across = Math.ceil(world.columns / spacing) + 1;
    const down = Math.ceil(world.rows / spacing) + 1;
    const lattice = Array.from({ length: across * down }, () => world.random());
    const ease = t => t * t * (3 - 2 * t);
    return Float64Array.from({ length: world.columns * world.rows }, (_, index) => {
        const x = columnOf(world, index) / spacing;
        const y = rowOf(world, index) / spacing;
        const i = Math.floor(x);
        const j = Math.floor(y);
        const at = (a, b) => lattice[b * across + a];
        const above = at(i, j) + (at(i + 1, j) - at(i, j)) * ease(x - i);
        const below = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * ease(x - i);
        return above + (below - above) * ease(y - j);
    });
}

// Chambers that stay apart: first a small one near the base, above all the others, which are
// spread down the whole map.
function digChambers(world, plan, keep) {
    const {
        chambers: [fewest, most], chamberSize: [smallest, largest], firstCaveRows: [firstTop, firstBottom],
        deepDropFromRow
    } = config.generation;
    const noise = noiseField(world);
    const taken = keep.slice();   // plus the surroundings of each chamber
    const count = between(world, fewest, most);
    const highest = firstBottom + 3;
    const lowest = world.rows - 3;

    // A chamber around a point, within the rows given; false if there's no room for it. Ceiling and
    // floor move up and down together from column to column, never past `limits`.
    const dig = (column, row, size, top, bottom, limits, allowed, [min, max]) => {
        const fits = index => {
            const x = columnOf(world, index);
            const y = rowOf(world, index);
            const shift = Math.round((noise[cellIndex(world, x, row)] - 0.5) * 3);
            return x > 0 && x < world.columns - 1 && y >= top + shift && y <= bottom + shift
                && y >= limits[0] && y <= limits[1] && !taken[index] && allowed(x);
        };
        const cells = growChamber(world, noise, cellIndex(world, column, row), size, fits);
        if (cells.length < min || cells.length > max) return false;

        for (const index of cells) {
            world.rock[index] = EMPTY;
            const x = columnOf(world, index);
            const y = rowOf(world, index);
            cover(world, taken, x, y, x, y, 2);
        }
        const mean = values => Math.round(values.reduce((sum, value) => sum + value, 0) / values.length);
        plan.chambers.push({
            cells,
            column: mean(cells.map(index => columnOf(world, index))),
            row: mean(cells.map(index => rowOf(world, index))),
            floor: rowOf(world, Math.max(...cells))
        });
        return true;
    };

    // Beside the base rather than under it, and no taller than a safe drop.
    const home = Math.floor((config.baseFirstColumn + config.baseLastColumn) / 2);
    const clear = x => x < config.baseFirstColumn - 1 || x > config.baseLastColumn + 1;
    while (!plan.chambers.length) {
        const column = home + (world.random() < 0.5 ? -1 : 1) * between(world, 6, 9);
        const top = between(world, firstTop, firstBottom - maxDrop + 1);
        const size = between(world, firstCaveSize[0], firstCaveSize[1]);
        dig(column, top + 3, size, top, top + maxDrop - 1, [firstTop, firstBottom], clear,
            [smallest, firstCaveSize[1] + 8]);
    }

    for (let tries = 0; plan.chambers.length < count && tries < 6000; tries++) {
        // Each chamber aims for its own slice of the depth, then anywhere if that is full.
        const aim = tries < 4000
            // Fewer of them near the top.
            ? highest + Math.floor(((plan.chambers.length - 1 + world.random()) / (count - 1)) ** 0.7 * (lowest - highest))
            : between(world, highest, lowest);
        const tall = aim - 5 < deepDropFromRow ? between(world, 4, maxDrop) : between(world, 5, 10);
        const top = Math.max(highest, aim - Math.floor(tall / 2));
        // The ceiling may move up 2 rows, so a chamber that close to the deep rows stays low too.
        const low = top - 2 < deepDropFromRow ? Math.min(tall, maxDrop) : tall;
        const bottom = Math.min(lowest, top + low - 1);
        const drawn = smallest + 4 + Math.floor(world.random() ** 2.2 * (largest - smallest - 14));
        const { calmAbove, calmSize, rampRows } = config.generation;
        const grown = Math.min(1, Math.max(0, (aim - calmAbove) / rampRows));
        const size = Math.min(drawn, Math.round(calmSize + (largest - calmSize) * grown));
        dig(between(world, 3, world.columns - 4), Math.floor((top + bottom) / 2), size, top, bottom,
            [highest, lowest], () => true, [smallest, largest]);
        // A run of failures means the map is full: nothing is lost if this falls a few short.
        if (plan.chambers.length >= fewest && tries >= 5000) break;
    }
}

// A cave of about `size` cells, wider than tall: grown from `start` towards the low noise, then
// smoothed.
function growChamber(world, noise, start, size, fits) {
    if (!fits(start)) return [];
    const wide = 1.5 + world.random();
    const radius = Math.sqrt(size / (Math.PI * wide));
    const column = columnOf(world, start);
    const row = rowOf(world, start);
    const score = index => Math.hypot((columnOf(world, index) - column) / wide, rowOf(world, index) - row) / radius
        + 2 * noise[index];

    const cave = new Set([start]);
    const edge = new Set(around(world, start).filter(fits));
    while (cave.size < size && edge.size) {
        let best;
        for (const index of edge) if (best === undefined || score(index) < score(best)) best = index;
        edge.delete(best);
        cave.add(best);
        for (const index of around(world, best)) if (!cave.has(index) && fits(index)) edge.add(index);
    }
    smooth(world, cave, fits);
    return largestPart(world, cave);
}

// Rounds a cave off: notches are filled in and thin tips cut away.
function smooth(world, cave, fits) {
    const before = new Set(cave);
    const near = new Set([...cave].flatMap(index => around(world, index, true)));
    for (const index of near) {
        const open = around(world, index, true).filter(other => before.has(other)).length;
        if (before.has(index)) {
            if (open <= 2) cave.delete(index);
        } else if (open >= 5 && fits(index)) {
            cave.add(index);
        }
    }
}

// The largest group of cells connected by their sides.
function largestPart(world, cells) {
    const left = new Set(cells);
    let largest = [];
    for (const start of cells) {
        if (!left.delete(start)) continue;
        const part = [start];
        for (const index of part) {   // grows while being walked
            for (const other of around(world, index)) {
                if (left.delete(other)) part.push(other);
            }
        }
        if (part.length > largest.length) largest = part;
    }
    return largest;
}

// Winding shafts, each going down through up to 3 chambers. The first starts at the first cave and
// each next one where the deepest ends, until the bottom is reached; the others branch off.
function digShafts(world, plan, keep) {
    const [fewest, most] = config.generation.shafts;
    const count = between(world, fewest, most);
    const linked = [plan.chambers[0]];
    const under = from => plan.chambers
        .filter(other => other.row >= from.row + 10 && other.row <= from.row + 36);
    const distance = (a, b) => Math.abs(a.column - b.column) + 2 * Math.abs(a.row - b.row);

    let failures = 0;
    for (let tries = 0; plan.shafts.length < count && tries < 400; tries++) {
        const deepest = linked.reduce((best, chamber) => chamber.row > best.row ? chamber : best);
        let from = under(deepest).length && failures < 4 ? deepest : pick(world, linked);
        const shaft = [];
        for (let leg = 0; leg < 3; leg++) {
            const unlinked = under(from).filter(other => !linked.includes(other));
            const targets = (unlinked.length ? unlinked : under(from))
                .sort((a, b) => distance(from, a) - distance(from, b));
            if (!targets.length) break;
            const to = targets[between(world, 0, Math.min(3, targets.length) - 1)];
            const dug = digLeg(world, keep, from, to);
            if (!dug) break;
            shaft.push(...dug);
            if (!linked.includes(to)) linked.push(to);
            from = to;
        }
        failures = shaft.length ? 0 : failures + 1;
        if (shaft.length) plan.shafts.push(shaft);
    }
}

// Digs a way one cell wide from a chamber into a lower one. Returns the cells dug, or null, with
// nothing dug, if none of a few tries found a way that leaves no drop too deep.
function digLeg(world, keep, from, to) {
    for (let attempt = 0; attempt < 3; attempt++) {
        const dug = findWay(world, keep, from, to)?.filter(index => world.rock[index] !== EMPTY);
        if (!dug?.length) continue;
        const rocks = dug.map(index => world.rock[index]);
        for (const index of dug) world.rock[index] = EMPTY;
        if (dug.every(index => dropsAreSafe(world, columnOf(world, index)))) return dug;
        dug.forEach((index, i) => world.rock[index] = rocks[i]);
    }
    return null;
}

// The cells of the cheapest way from one chamber into another, by random costs so that it winds.
// It goes down or along, and up only where it is already open. No step may open a drop too deep,
// which makes it zigzag above deepDropFromRow; below, going straight down comes cheap.
function findWay(world, keep, from, to) {
    const { deepDropFromRow } = config.generation;
    const noise = noiseField(world);
    const left = Math.max(1, Math.min(from.column, to.column) - 14);
    const right = Math.min(world.columns - 2, Math.max(from.column, to.column) + 14);
    const last = Math.min(world.rows - 3, to.floor + 3);
    const target = new Set(to.cells);
    const isEmpty = index => world.rock[index] === EMPTY;
    const openCells = (index, step) => {   // how many in a row, above or below a cell
        let count = 0;
        while (isEmpty(index + step * (count + 1))) count++;
        return count;
    };

    // A state is a cell and the number of open cells above it, those of the way included.
    const levels = 16;
    const best = new Map();
    const queue = [];   // queue[cost] lists the states reached at that cost
    const offer = (index, above, cost, before) => {
        const state = index * levels + Math.min(above, levels - 1);
        if (best.get(state)?.cost <= cost) return;
        best.set(state, { cost, before });
        (queue[cost] ??= []).push(state);
    };
    for (const index of from.cells) offer(index, openCells(index, -world.columns), 0, null);

    for (let cost = 0; cost < queue.length; cost++) {
        for (const state of queue[cost] ?? []) {
            if (best.get(state).cost < cost) continue;
            const index = Math.floor(state / levels);
            if (target.has(index)) {
                const way = [];
                for (let at = state; at !== null; at = best.get(at).before) way.push(Math.floor(at / levels));
                return way;
            }
            for (const next of around(world, index)) {
                const column = columnOf(world, next);
                const row = rowOf(world, next);
                const open = isEmpty(next);
                const fall = next === index + world.columns;
                if (keep[next] || column < left || column > right || row > last) continue;
                if (!open && next === index - world.columns) continue;
                const above = fall ? state % levels + 1 : openCells(next, -world.columns);
                if ((fall || !open) && row - above < deepDropFromRow
                    && above + 1 + openCells(next, world.columns) > maxDrop) continue;
                const price = open ? 4
                    : 2 + Math.floor(noise[next] * (fall && row >= deepDropFromRow ? 4 : 12));
                offer(next, above, cost + price, state);
            }
        }
    }
    return null;
}

// Whether no open run of a column that starts above deepDropFromRow is longer than a safe drop.
function dropsAreSafe(world, column) {
    let length = 0;
    for (let row = 1; row < world.rows; row++) {
        if (world.rock[cellIndex(world, column, row)] !== EMPTY) {
            length = 0;
        } else if (++length > maxDrop && row - length + 1 < config.generation.deepDropFromRow) {
            return false;
        }
    }
    return true;
}

// More caves, dry ones, in the zones that ask for them.
function digCaverns(world, plan, keep) {
    for (const { rows: [from, to], caves = 0, caveSize } of config.generation.lower) {
        for (let n = 0; n < caves; n++) {
            const cells = cave(world, caveSize, from, to).cells.filter(index => !keep[index]);
            for (const index of cells) world.rock[index] = EMPTY;
            plan.caverns.push(cells);
        }
    }
}

// Voids of other shapes. Above the deep rows, ledges are left so that no drop gets too long.
function digVoids(world, plan, keep) {
    const rock = world.rock.slice();
    const spare = keep.slice();   // pockets, and clay about to pour, stay shut in
    for (const index of [...plan.pockets.flat(), ...plan.slumps.flat()]) {
        for (const near of [index, ...around(world, index, true)]) spare[near] = 1;
    }
    const opened = config.generation.voids.flatMap(({ rows: [top, bottom], ...counts }) =>
        carveVoids(world, spare, counts, top, bottom));
    for (const index of [...opened].reverse()) {
        if (dropsAreSafe(world, columnOf(world, index))) continue;
        world.rock[index] = rock[index];
        world.fluid[index] = 0;
    }
    plan.voids = opened.filter(index => world.rock[index] === EMPTY);
    settle(world);
}

// Pools of water and heaps of sand in some chambers, left to run until they are at rest.
function fillCaves(world, plan) {
    const { sandFromRow, waterFromRow } = config.generation;
    for (const chamber of plan.chambers.slice(1)) {   // the first cave stays dry and clear
        const draw = world.random();
        if (draw < poolShare && chamber.floor >= waterFromRow) {
            const level = chamber.floor - between(world, 0, 2);
            for (const index of chamber.cells) {
                if (rowOf(world, index) >= level) world.fluid[index] = WATER;
            }
        } else if (draw < poolShare + pileShare && chamber.floor >= sandFromRow) {
            const peak = columnOf(world, pick(world, chamber.cells));
            for (const index of chamber.cells) {
                if (Math.abs(columnOf(world, index) - peak) <= 1) world.fluid[index] = SAND;
            }
        }
    }
    settle(world);
}

// Runs the fluids of the game until nothing moves. Any that never stops is taken out.
export function settle(world) {
    for (;;) {
        const fluids = createFluids();
        wakeAll(fluids, world);
        for (let step = 0; step < 1000 && fluids.active.size; step++) stepFluids(fluids, world);
        if (!fluids.active.size) return;
        // Only what is still on the move goes: cells merely awake, a shut pocket's among them, stay.
        const before = world.fluid.slice();
        stepFluids(fluids, world);
        const moving = [...fluids.active].filter(index => world.fluid[index] !== before[index]);
        for (const index of moving.length ? moving : fluids.active) world.fluid[index] = 0;
    }
}

// Sand and water in turn. A pocket stays off the side walls and never touches a cave or another
// pocket, not even by a corner, so solid rock closes it in on all sides.
function digPockets(world, plan, keep) {
    const { pockets, pocketSize: [smallest, largest], sandFromRow, waterFromRow } = config.generation;
    const bottom = world.rows - 2;

    for (let tries = 0; plan.pockets.length < pockets && tries < 20000; tries++) {
        const kind = plan.pockets.length % 2 ? WATER : SAND;
        const top = kind === SAND ? sandFromRow : waterFromRow;
        const fits = index => {
            const column = columnOf(world, index);
            const row = rowOf(world, index);
            return column > 0 && column < world.columns - 1 && row >= top && row <= bottom
                && !keep[index] && world.rock[index] !== EMPTY
                && around(world, index, true).every(other => world.rock[other] !== EMPTY);
        };
        const start = randomCell(world, top, bottom);
        if (world.random() >= ramp(rowOf(world, start), top)) continue;
        const cells = growBlob(world, start, between(world, smallest, largest), fits);
        if (cells.length < smallest) continue;
        for (const index of cells) {
            world.rock[index] = EMPTY;
            world.fluid[index] = kind;
        }
        plan.pockets.push(cells);
    }
}

// Petroleum, in pockets like the others: closed in by rock, with no hot rock touching them.
function digOil(world, plan, keep) {
    const { oilPockets, oilFromRow, pocketSize: [smallest, largest] } = config.generation;
    const bottom = world.rows - 2;
    const fits = index => {
        const column = columnOf(world, index);
        const row = rowOf(world, index);
        return column > 0 && column < world.columns - 1 && row >= oilFromRow && row <= bottom && !keep[index]
            && plain.has(world.rock[index]) && around(world, index, true)
                .every(other => world.rock[other] !== EMPTY && world.rock[other] !== ROCK.hot);
    };
    plan.oil = [];
    for (let tries = 0; plan.oil.length < oilPockets && tries < 20000; tries++) {
        const start = randomCell(world, oilFromRow, bottom);
        if (world.random() >= ramp(rowOf(world, start), oilFromRow)) continue;
        const cells = growBlob(world, start, between(world, smallest, largest), fits);
        if (cells.length < smallest) continue;
        for (const index of cells) {
            world.rock[index] = EMPTY;
            world.fluid[index] = OIL;
            world.crack[index] = 0;
        }
        plan.oil.push(cells);
    }
}

// Parts of the clay lenses turn into clay that pours. Like the pockets, they touch no empty cell, not
// even by a corner, so they are at rest until something is dug beside them.
function pourClay(world, plan, keep) {
    const { slumps, slumpSize: [smallest, largest] } = config.generation;
    const fits = index => world.rock[index] === ROCK.clay && !keep[index]
        && rowOf(world, index) >= config.generation.slumpFromRow
        && around(world, index, true).every(other => world.rock[other] !== EMPTY);

    let clay = [];   // where one could start
    world.rock.forEach((rock, index) => { if (fits(index)) clay.push(index); });
    while (plan.slumps.length < slumps && clay.length) {
        const start = pick(world, clay);
        if (world.random() >= ramp(rowOf(world, start), config.generation.slumpFromRow)) continue;
        const cells = growBlob(world, start, between(world, smallest, largest), fits);
        if (cells.length < smallest) {
            clay = clay.filter(index => !cells.includes(index));
            continue;
        }
        for (const index of cells) {
            world.rock[index] = EMPTY;
            world.fluid[index] = SLUMP;
        }
        plan.slumps.push(cells);
        clay = clay.filter(fits);   // fewer, now that there are empty cells to stay clear of
    }
}

// Rubble, ice, gas shale, hot rock, loose and cracked earth, all in place of plain rock. The shallowest patch of each
// comes first and stands alone: no other hazard near it, and the rest of its kind deeper.
function layHazards(world, plan, keep) {
    const {
        iceRows, gasFromRow, gasSeams, hotFromRow, hotPatches, firstCaveRows, looseRows, loosePatches,
        crumblyRows, crumblyPatches
    } = config.generation;
    const quiet = keep.slice();   // plus the surroundings of the lone patches
    const lone = plan.vaults[0];
    cover(world, quiet, lone.left, lone.top, lone.right, lone.bottom, quietReach);
    const free = index => !quiet[index] && plain.has(world.rock[index]);
    const bottom = world.rows - 2;

    // Rubble hangs from the ceilings of the chambers, the first cave excepted, and lies over pockets.
    const overCaves = plan.chambers.slice(1).flatMap(chamber => chamber.cells).concat(plan.caverns.flat())
        .filter(index => world.fluid[index] !== SAND)
        .map(index => index - world.columns);
    const overPockets = plan.pockets.flat().map(index => index - world.columns);
    const rubble = roofs => {
        const all = [...roofs];
        return (from, to) => {
        const fits = index => roofs.has(index) && free(index) && rowOf(world, index) >= from;
        const first = from * world.columns;
        const last = (to + 1) * world.columns;
        const starts = all.filter(index => index >= first && index < last && free(index));
        if (!starts.length) return [];
        const patch = growBlob(world, pick(world, starts), between(world, 2, 5), fits, true);
        // Now and then a second cobble on top.
        const top = patch.map(index => index - world.columns)
            .filter(index => free(index) && rowOf(world, index) >= from && world.random() < 0.2);
        return patch.concat(top);
        };
    };

    // Ice lies within 2 cells of water, mostly where there is air above it to walk in.
    const shores = [];   // the cells beside water, which stays put while hazards are laid
    world.fluid.forEach((fluid, index) => { if (fluid === WATER) shores.push(...around(world, index)); });
    const ice = (from, to) => {
        const water = index => world.fluid[index] === WATER;
        const inRows = index => rowOf(world, index) >= from && rowOf(world, index) <= to;
        const banks = shores.filter(other => inRows(other) && free(other));
        if (!banks.length) return [];
        const walkable = banks.filter(index => world.rock[index - world.columns] === EMPTY && !water(index - world.columns));
        const fits = index => inRows(index) && free(index) && around(world, index, true)
            .some(other => water(other) || around(world, other, true).some(water));
        return growBlob(world, pick(world, walkable.length ? walkable : banks), between(world, 3, 7), fits);
    };

    // A seam runs along, stepping up or down now and then.
    const gas = (from, to) => {
        let column = between(world, 1, world.columns - 2);
        let row = between(world, from, to);
        const along = world.random() < 0.5 ? -1 : 1;
        const size = between(world, 3, 8);
        const seam = [];
        const add = () => {
            const index = cellIndex(world, column, row);
            const fits = isInside(world, column, row) && row >= Math.max(from, gasFromRow) && free(index);
            if (fits) seam.push(index);
            return fits;
        };
        while (seam.length < size && add()) {
            if (world.random() < 0.25) {
                row += world.random() < 0.5 ? -1 : 1;
                if (!add()) break;
            }
            column += along;
        }
        return seam;
    };

    const hot = (from, to) => growBlob(world, randomCell(world, from, to), between(world, 3, 8),
        index => rowOf(world, index) >= Math.max(from, hotFromRow) && free(index));

    // Only in soil, which it looks like.
    const loose = (from, to) => growBlob(world, randomCell(world, from, to), between(world, 3, 7),
        index => rowOf(world, index) >= from && rowOf(world, index) <= looseRows[1]
            && free(index) && world.rock[index] === ROCK.soil);

    // Only in packed earth, which it looks like.
    const crumbly = (from, to) => {
        const fits = index => rowOf(world, index) >= from && rowOf(world, index) <= to && free(index)
            && world.rock[index] === ROCK.packed;
        const starts = [];
        world.rock.forEach((rock, index) => { if (fits(index)) starts.push(index); });
        return starts.length ? growBlob(world, pick(world, starts), between(world, 2, 6), fits) : [];
    };

    const kinds = [
        { id: ROCK.rubble, count: rubbleCeilings, rows: [config.generation.rubbleFromRow, bottom], make: rubble(new Set(overCaves)) },
        { id: ROCK.ice, count: icePatches, rows: iceRows, make: ice },
        { id: ROCK.gas, count: gasSeams, rows: [gasFromRow, bottom], make: gas },
        { id: ROCK.hot, count: hotPatches, rows: [hotFromRow, bottom], make: hot },
        { id: ROCK.loose, count: loosePatches, rows: looseRows, make: loose },
        { id: ROCK.crumbly, count: crumblyPatches, rows: crumblyRows, make: crumbly }
    ];
    const lay = (kind, patch) => {
        for (const index of patch) world.rock[index] = kind.id;
    };

    // The lone patches, each found as high as it can be.
    for (const kind of kinds) {
        const [from, to] = kind.rows;
        kind.next = from;
        search: for (let top = from; top <= to; top += 4) {
            for (let tries = 0; tries < 40; tries++) {
                const patch = kind.make(top, Math.min(top + 5, to));
                if (patch.length < 2) continue;
                lay(kind, patch);
                for (const index of patch) {
                    const x = columnOf(world, index);
                    const y = rowOf(world, index);
                    cover(world, quiet, x, y, x, y, quietReach);
                }
                kind.next = rowOf(world, Math.max(...patch)) + 4;
                break search;
            }
        }
    }
    // Over pockets, rubble is no shallower than the lone patch.
    const pocketRubble = { ...kinds[0], count: rubblePockets, make: rubble(new Set(overPockets)) };
    // And more of it further down.
    const more = (id, count, rows, make) => ({
        id, count, rows, make, next: Math.max(rows[0], kinds.find(kind => kind.id === id).next)
    });
    // Cracked earth down here is in any plain rock, not only in packed earth.
    const buried = (from, to) => growBlob(world, randomCell(world, from, to), between(world, 2, 6),
        index => rowOf(world, index) >= from && rowOf(world, index) <= to && free(index));
    const lower = config.generation.lower.flatMap(({ rows, crumbly: patches, rubble: roofs }) => [
        more(ROCK.rubble, roofs, rows, rubble(new Set(overCaves))), more(ROCK.crumbly, patches, rows, buried)
    ]);
    for (const kind of [...kinds, pocketRubble, ...lower]) {
        const to = kind.rows[1];
        let placed = 0;
        for (let tries = 0; placed < kind.count && tries < kind.count * 20 && kind.next <= to; tries++) {
            const patch = kind.make(kind.next, to);
            if (patch.length < 2 || world.random() >= ramp(rowOf(world, patch[0]), kind.rows[0])) continue;
            lay(kind, patch);
            placed++;
        }
    }
}

// Boulders take the place of plain rock that has cave air beside or under it.
function layBoulders(world, keep) {
    const { boulders, boulderFromRow, lower } = config.generation;
    const air = index => world.rock[index] === EMPTY && !world.fluid[index];
    const spots = [];
    world.rock.forEach((rock, index) => {
        if (rowOf(world, index) < boulderFromRow || keep[index] || !plain.has(rock)) return;
        if ([index + world.columns, index - 1, index + 1].some(air)) spots.push(index);
    });
    for (const index of shuffle(world, spots.filter(index => world.random() < ramp(rowOf(world, index), boulderFromRow))).slice(0, boulders)) world.rock[index] = ROCK.boulder;
    for (const { rows: [from, to], boulders: more } of lower) {
        const left = spots.filter(index => world.rock[index] !== ROCK.boulder
            && rowOf(world, index) >= from && rowOf(world, index) <= to);
        for (const index of shuffle(world, left).slice(0, more)) world.rock[index] = ROCK.boulder;
    }
}

// Flat patches of fractured rock, of any kind but obsidian and what already falls by itself.
function layFractures(world, keep) {
    const { fractures, fractureSize: [smallest, largest], fractureFromRow } = config.generation;
    const whole = new Set([ROCK.obsidian, ROCK.rubble, ROCK.loose, ROCK.crumbly, ROCK.boulder, EMPTY]);
    const bottom = world.rows - 2;
    for (let placed = 0, tries = 0; placed < fractures && tries < fractures * 20; tries++) {
        const row = fractureFromRow + Math.floor(Math.sqrt(world.random()) * (bottom - fractureFromRow + 1));
        const fits = index => Math.abs(rowOf(world, index) - row) <= 1 && rowOf(world, index) <= bottom
            && !keep[index] && !world.crack[index] && !whole.has(world.rock[index]);
        if (world.random() >= ramp(row, fractureFromRow)) continue;
        const start = cellIndex(world, between(world, 0, world.columns - 1), row);
        const cells = growBlob(world, start, between(world, smallest, largest), fits);
        if (cells.length < smallest) continue;
        for (const index of cells) world.crack[index] = 1;
        placed++;
    }
}

// Studs the floor of each vault with rubies and diamonds, at least one of each. Returns how many
// of each gem of config.gems went in.
function fillVaults(world, plan) {
    const used = config.gems.map(() => 0);
    const ruby = config.gems.findIndex(gem => gem.key === "ruby");
    const diamond = config.gems.findIndex(gem => gem.key === "diamond");
    for (const vault of plan.vaults) {
        const floor = Array.from({ length: vault.right - vault.left - 1 },
            (_, i) => cellIndex(world, vault.left + 1 + i, vault.bottom - 1));
        const diamonds = between(world, 1, vault.gems - 1);
        shuffle(world, floor).slice(0, vault.gems).forEach((index, n) => {
            const kind = n < diamonds ? diamond : ruby;
            world.gem[index] = kind + 1;
            used[kind]++;
        });
    }
    return used;
}

// With the vaults' share, exactly config.gems[i].count of each kind, in plain rock, in clusters that
// don't share a side with their own kind. Rock beside cave air gets caveGemBias times as many.
function scatterGems(world, plan, inVaults, wanted) {
    const { gemCluster, veinCluster, caveGemBias } = config.generation;
    const vaultCells = new Uint8Array(world.rock.length);
    for (const { left, top, right, bottom } of plan.vaults) cover(world, vaultCells, left, top, right, bottom, 0);
    const caveAir = index => rowOf(world, index) > 0 && world.rock[index] === EMPTY && !world.fluid[index]
        && !vaultCells[index];
    const beside = Uint8Array.from(world.rock, (_, index) => around(world, index).some(caveAir) ? 1 : 0);

    config.gems.forEach((gem, i) => {
        if (!wanted(gem)) return;
        const { count, fromRow, toRow, mineral } = gem;
        const id = i + 1;
        const [smallest, largest] = mineral ? veinCluster : gemCluster;
        const apart = index => !world.gem[index] && around(world, index).every(other => world.gem[other] !== id);
        const sorted = [[], []];   // cells away from cave air, cells beside it
        for (let index = fromRow * world.columns; index < (toRow + 1) * world.columns; index++) {
            if (plain.has(world.rock[index]) && !vaultCells[index]) sorted[beside[index]].push(index);
        }
        const [away, near] = sorted;
        const left = count - inVaults[i];
        const share = Math.round(left * caveGemBias * near.length / (caveGemBias * near.length + away.length));

        for (const [cells, wanted] of [[near, share], [away, left - share]]) {
            const own = new Set(cells);
            const fits = index => own.has(index) && apart(index);
            let missing = wanted;
            while (missing > 0 && cells.length) {
                const size = Math.min(between(world, smallest, largest), missing);
                const cluster = growBlob(world, pick(world, cells), size, fits);
                for (const index of cluster) world.gem[index] = id;
                missing -= cluster.length;
            }
        }
    });
}
