// Makes the map of a seed. All randomness comes from world.random, so the same seed gives the same map.
import { config } from "./config.js";
import { EMPTY, SAND, WATER, cellIndex, createWorld, isInside } from "./world.js";

const waveSpacing = 10;   // columns between the random heights a layer border passes through

export function generateWorld(seed) {
    const world = createWorld(seed);
    layLayers(world);
    layClay(world);
    layGranite(world);
    digPockets(world);
    scatterGems(world);   // last, so that they only land in rock that stays
    return world;
}

function rockId(key) {
    return config.rocks.findIndex(rock => rock.key === key) + 1;
}

// A whole number from `low` to `high`, both included.
function between(world, low, high) {
    return low + Math.floor(world.random() * (high - low + 1));
}

function randomCell(world, fromRow, toRow) {
    const column = between(world, 0, world.columns - 1);
    return cellIndex(world, column, between(world, fromRow, toRow));
}

function rowOf(world, index) {
    return Math.floor(index / world.columns);
}

// The neighbours of a cell that are on the map: 4 of them, or 8 with the diagonals.
function around(world, index, diagonals = false) {
    const column = index % world.columns;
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

// Up to `size` connected cells, grown at random from `start` through cells that `fits` accepts.
// None if `start` itself doesn't fit.
function growBlob(world, start, size, fits) {
    if (!fits(start)) return [];
    const cells = [start];
    while (cells.length < size) {
        const next = cells.flatMap(index => around(world, index))
            .filter(index => !cells.includes(index) && fits(index));
        if (!next.length) break;
        cells.push(next[between(world, 0, next.length - 1)]);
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
        if (!(rock.fromRow > 1)) return;   // soil is there already; clay and granite have no rows
        const wave = wavyLine(world);
        for (let column = 0; column < world.columns; column++) {
            for (let row = rock.fromRow + wave[column]; row < world.rows - 1; row++) {
                world.rock[cellIndex(world, column, row)] = i + 1;
            }
        }
    });
}

// Flat ellipses, wholly within config.generation.clayRows.
function layClay(world) {
    const { clayLenses, clayRows: [top, bottom] } = config.generation;
    const clay = rockId("clay");
    for (let n = 0; n < clayLenses; n++) {
        const halfWidth = between(world, 2, 5);
        const halfHeight = between(world, 0, 1);
        const column = between(world, halfWidth, world.columns - 1 - halfWidth);
        const row = between(world, top + halfHeight, bottom - halfHeight);
        for (let dy = -halfHeight; dy <= halfHeight; dy++) {
            for (let dx = -halfWidth; dx <= halfWidth; dx++) {
                if ((dx / (halfWidth + 0.5)) ** 2 + (dy / (halfHeight + 0.5)) ** 2 > 1) continue;
                world.rock[cellIndex(world, column + dx, row + dy)] = clay;
            }
        }
    }
}

// Boulders never share a side, so none grows past its size.
function layGranite(world) {
    const { graniteBoulders, graniteSize: [smallest, largest], graniteFromRow } = config.generation;
    const granite = rockId("granite");
    const bottom = world.rows - 2;
    const fits = index => {
        const row = rowOf(world, index);
        return row >= graniteFromRow && row <= bottom && world.rock[index] !== granite
            && around(world, index).every(other => world.rock[other] !== granite);
    };

    let placed = 0;
    while (placed < graniteBoulders) {
        // The square root makes boulders more frequent the deeper you go.
        const row = graniteFromRow + Math.floor(Math.sqrt(world.random()) * (bottom - graniteFromRow + 1));
        const start = cellIndex(world, between(world, 0, world.columns - 1), row);
        const cells = growBlob(world, start, between(world, smallest, largest), fits);
        if (cells.length < smallest) continue;
        for (const index of cells) world.rock[index] = granite;
        placed++;
    }
}

// Sand and water in turn. A pocket stays off the side walls and never touches another, not even by
// a corner, so solid rock closes it in on all sides.
function digPockets(world) {
    const { pockets, pocketSize: [smallest, largest], sandFromRow, waterFromRow } = config.generation;
    const bottom = world.rows - 2;

    let placed = 0;
    while (placed < pockets) {
        const kind = placed % 2 ? WATER : SAND;
        const top = kind === SAND ? sandFromRow : waterFromRow;
        const fits = index => {
            const column = index % world.columns;
            const row = rowOf(world, index);
            return column > 0 && column < world.columns - 1 && row >= top && row <= bottom
                && !nearBase(column, row) && !world.fluid[index]
                && around(world, index, true).every(other => !world.fluid[other]);
        };
        const cells = growBlob(world, randomCell(world, top, bottom), between(world, smallest, largest), fits);
        if (cells.length < smallest) continue;
        for (const index of cells) {
            world.rock[index] = EMPTY;
            world.fluid[index] = kind;
        }
        placed++;
    }
}

function nearBase(column, row) {
    const reach = config.generation.baseClearance;
    return row <= reach && column >= config.baseFirstColumn - reach && column <= config.baseLastColumn + reach;
}

// Exactly config.gems[i].count of each kind, in clusters that don't share a side with their own kind.
function scatterGems(world) {
    const [smallest, largest] = config.generation.gemCluster;
    config.gems.forEach(({ count, fromRow, toRow }, i) => {
        const id = i + 1;
        const fits = index => {
            const row = rowOf(world, index);
            return row >= fromRow && row <= toRow && world.rock[index] !== EMPTY && !world.gem[index]
                && around(world, index).every(other => world.gem[other] !== id);
        };

        let left = count;
        while (left > 0) {
            const size = Math.min(between(world, smallest, largest), left);
            const cells = growBlob(world, randomCell(world, fromRow, toRow), size, fits);
            for (const index of cells) world.gem[index] = id;
            left -= cells.length;
        }
    });
}
