import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, FLOOR, SAND, WATER } from "../digger/world.js";
import { generateWorld } from "../digger/generate.js";

const { columns, rows, generation } = config;
const worlds = Array.from({ length: 20 }, (_, seed) => generateWorld(seed));
const rockId = key => config.rocks.findIndex(rock => rock.key === key) + 1;
const columnOf = index => index % columns;
const rowOf = index => Math.floor(index / columns);

function neighbours(index, diagonals = false) {
    const found = [];
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            const column = columnOf(index) + dx;
            const row = rowOf(index) + dy;
            if (!dx && !dy || dx && dy && !diagonals) continue;
            if (column >= 0 && column < columns && row >= 0 && row < rows) found.push(row * columns + column);
        }
    }
    return found;
}

// Groups of cells with the same nonzero value, connected by their sides.
function groups(values) {
    const seen = new Set();
    const found = [];
    values.forEach((value, start) => {
        if (!value || seen.has(start)) return;
        const cells = [start];
        seen.add(start);
        for (const index of cells) {   // grows while being walked
            for (const other of neighbours(index)) {
                if (values[other] !== value || seen.has(other)) continue;
                seen.add(other);
                cells.push(other);
            }
        }
        found.push({ value, cells });
    });
    return found;
}

test("the same seed gives the same map, another seed another one", () => {
    const first = generateWorld(77);
    const again = generateWorld(77);
    for (const layer of ["rock", "gem", "fluid"]) assert.deepEqual(first[layer], again[layer]);
    assert.equal(first.random(), again.random());

    const other = generateWorld(78);
    for (const layer of ["rock", "gem", "fluid"]) assert.notDeepEqual(first[layer], other[layer]);
});

test("every map holds the same gems, in rock, within their rows", () => {
    for (const world of worlds) {
        const counts = config.gems.map(() => 0);
        let value = 0;
        world.gem.forEach((id, index) => {
            if (!id) return;
            const gem = config.gems[id - 1];
            counts[id - 1]++;
            value += gem.value;
            assert.ok(rowOf(index) >= gem.fromRow && rowOf(index) <= gem.toRow);
            assert.ok(world.rock[index] !== EMPTY && world.rock[index] !== FLOOR);
            assert.equal(world.fluid[index], 0);
        });
        assert.deepEqual(counts, config.gems.map(gem => gem.count));
        assert.equal(value, 10180);

        const sizes = groups(world.gem).map(group => group.cells.length);
        assert.ok(Math.max(...sizes) <= generation.gemCluster[1]);
        assert.ok(sizes.some(size => size > 1));
    }
});

test("the sky and the floor are left alone", () => {
    for (const world of worlds) {
        for (let column = 0; column < columns; column++) {
            const floor = (rows - 1) * columns + column;
            assert.equal(world.rock[column], EMPTY);
            assert.equal(world.rock[floor], FLOOR);
            for (const index of [column, floor]) {
                assert.equal(world.gem[index], 0);
                assert.equal(world.fluid[index], 0);
            }
        }
    }
});

test("pockets are closed, sized and deep enough", () => {
    for (const world of worlds) {
        const pockets = groups(world.fluid);
        assert.equal(pockets.length, generation.pockets);
        const sand = pockets.filter(pocket => pocket.value === SAND).length;
        const water = pockets.filter(pocket => pocket.value === WATER).length;
        assert.equal(sand + water, pockets.length);
        assert.ok(Math.abs(sand - water) <= 1);

        for (const { value, cells } of pockets) {
            const [smallest, largest] = generation.pocketSize;
            assert.ok(cells.length >= smallest && cells.length <= largest);
            const top = value === SAND ? generation.sandFromRow : generation.waterFromRow;
            const own = new Set(cells);
            for (const index of cells) {
                assert.equal(world.rock[index], EMPTY);
                assert.ok(rowOf(index) >= top);
                for (let base = config.baseFirstColumn; base <= config.baseLastColumn; base++) {
                    const distance = Math.max(Math.abs(columnOf(index) - base), rowOf(index));
                    assert.ok(distance > generation.baseClearance);
                }
                const around = neighbours(index, true);
                assert.equal(around.length, 8);
                for (const other of around) {
                    if (!own.has(other)) assert.ok(world.rock[other] !== EMPTY && world.fluid[other] === 0);
                }
            }
        }

        // Below the sky there is no empty cell outside the pockets.
        world.rock.forEach((rock, index) => {
            if (rowOf(index) > 0 && rock === EMPTY) assert.notEqual(world.fluid[index], 0);
        });
    }
});

test("all five rocks are there, each in its place", () => {
    const [soil, sandstone, basalt, clay, granite] = ["soil", "sandstone", "basalt", "clay", "granite"].map(rockId);
    for (const world of worlds) {
        for (const id of [soil, sandstone, basalt, clay, granite]) assert.ok(world.rock.includes(id));

        world.rock.forEach((rock, index) => {
            const row = rowOf(index);
            if (rock === sandstone) assert.ok(row >= config.rocks[sandstone - 1].fromRow - generation.borderWave);
            if (rock === basalt) assert.ok(row >= config.rocks[basalt - 1].fromRow - generation.borderWave);
            if (rock === soil) assert.ok(row <= config.rocks[soil - 1].toRow + generation.borderWave);
            if (rock === clay) assert.ok(row >= generation.clayRows[0] && row <= generation.clayRows[1]);
            if (rock === granite) assert.ok(row >= generation.graniteFromRow);
        });

        // Pockets may have cut into a boulder, so only the largest size is certain.
        for (const boulder of groups(world.rock.map(rock => rock === granite ? 1 : 0))) {
            assert.ok(boulder.cells.length <= generation.graniteSize[1]);
        }
    }
});
