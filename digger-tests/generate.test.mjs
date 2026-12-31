import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, FLOOR, ROCK, SAND, SLUMP, WATER } from "../digger/world.js";
import { createFluids, stepFluids, wakeAll } from "../digger/fluids.js";
import { generateWorld } from "../digger/generate.js";

const { columns, rows, generation } = config;
const seeds = Array.from({ length: 30 }, (_, seed) => seed);
const worlds = seeds.map(seed => generateWorld(seed));
const columnOf = index => index % columns;
const rowOf = index => Math.floor(index / columns);
const plain = [ROCK.soil, ROCK.clay, ROCK.sandstone, ROCK.granite, ROCK.basalt,
    ROCK.packed, ROCK.limestone, ROCK.slate,
    ROCK.marble, ROCK.permafrost, ROCK.tarstone, ROCK.gneiss, ROCK.darkstone,
    ROCK.schist, ROCK.sandrock, ROCK.shale, ROCK.conglomerate, ROCK.quartzite, ROCK.chalk];
// The rules of the natural ground are for the rows above the deep mines, which have their own.
const upper = config.mines[0].fromRow;
const hazards = [ROCK.rubble, ROCK.ice, ROCK.gas, ROCK.hot, ROCK.loose, ROCK.crumbly];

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
function groups(values, diagonals = false) {
    const seen = new Set();
    const found = [];
    values.forEach((value, start) => {
        if (!value || seen.has(start)) return;
        const cells = [start];
        seen.add(start);
        for (const index of cells) {   // grows while being walked
            for (const other of neighbours(index, diagonals)) {
                if (values[other] !== value || seen.has(other)) continue;
                seen.add(other);
                cells.push(other);
            }
        }
        found.push({ value, cells });
    });
    return found;
}

// The cells connected by their sides to `start` that `passes` accepts.
function reach(start, passes) {
    const cells = new Set([start]);
    for (const index of cells) {
        for (const other of neighbours(index)) if (passes(other)) cells.add(other);
    }
    return cells;
}

const interior = vault => {
    const cells = [];
    for (let row = vault.top + 1; row < vault.bottom; row++) {
        for (let column = vault.left + 1; column < vault.right; column++) cells.push(row * columns + column);
    }
    return cells;
};

const within = (value, [low, high]) => value >= low && value <= high;

const nearBase = index => {
    const clear = generation.baseClearance;
    return rowOf(index) <= clear && columnOf(index) >= config.baseFirstColumn - clear
        && columnOf(index) <= config.baseLastColumn + clear;
};

test("the same seed gives the same map, another seed another one", () => {
    const first = generateWorld(77);
    const again = generateWorld(77);
    for (const layer of ["rock", "gem", "fluid"]) assert.deepEqual(first[layer], again[layer]);
    assert.equal(first.random(), again.random());

    const other = generateWorld(78);
    for (const layer of ["rock", "gem", "fluid"]) assert.notDeepEqual(first[layer], other[layer]);
});

test("a map is made well within a second", () => {
    const before = performance.now();
    for (let seed = 1000; seed < 1010; seed++) generateWorld(seed);
    assert.ok((performance.now() - before) / 10 < 500);
});

test("the sky and the floor are left alone, and no cave opens to the surface", () => {
    for (const world of worlds) {
        for (let column = 0; column < columns; column++) {
            const floor = (rows - 1) * columns + column;
            assert.equal(world.rock[column], EMPTY);
            assert.equal(world.rock[floor], FLOOR);
            for (const index of [column, floor]) {
                assert.equal(world.gem[index], 0);
                assert.equal(world.fluid[index], 0);
            }
            assert.notEqual(world.rock[columns + column], EMPTY);
        }
    }
});

test("the ground under the base is solid and free of danger", () => {
    for (const world of worlds) {
        world.rock.forEach((rock, index) => {
            if (rowOf(index) === 0 || !nearBase(index)) return;
            assert.ok(plain.includes(rock));
            assert.equal(world.fluid[index], 0);
        });
    }
});

// The scripted rooms of layouts.js are hand drawn: the rules for the natural ground don't bind them.
const scriptedIn = world => new Set(world.layout.scripted);

test("every empty cell belongs to a chamber, a shaft, a pocket, a vault, a room or a niche", () => {
    for (const world of worlds) {
        const { chambers, shafts, pockets, oil, slumps, vaults, niches, stations, deep, caverns, voids } = world.layout;
        const dug = new Set([...slumps.flat(), ...chambers.flatMap(chamber => chamber.cells), ...shafts.flat(),
            ...pockets.flat(), ...oil.flat(), ...vaults.flatMap(interior), ...niches, ...stations, ...deep, ...caverns.flat(), ...voids]);
        world.rock.forEach((rock, index) => {
            if (rowOf(index) > 0 && rock === EMPTY) assert.ok(dug.has(index));
        });
    }
});

test("chambers are the right number and size, hollow, connected and apart", () => {
    for (const world of worlds) {
        const { chambers } = world.layout;
        assert.ok(within(chambers.length, generation.chambers), `${chambers.length} chambers`);
        const owner = new Map();
        chambers.forEach(({ cells }, n) => {
            assert.ok(within(cells.length, generation.chamberSize), `chamber of ${cells.length}`);
            const own = new Set(cells);
            assert.equal(reach(cells[0], index => own.has(index)).size, cells.length);
            for (const index of cells) {
                assert.equal(world.rock[index], EMPTY);
                owner.set(index, n);
            }
        });
        for (const [index, n] of owner) {
            for (const other of neighbours(index, true)) assert.ok((owner.get(other) ?? n) === n);
        }
    }
});

test("the first cave is small, shallow, dry and beside the base, the others deeper", () => {
    for (const world of worlds) {
        const [first, ...others] = world.layout.chambers;
        const home = (config.baseFirstColumn + config.baseLastColumn) / 2;
        assert.ok(first.cells.length <= 40);
        for (const index of first.cells) {
            assert.ok(within(rowOf(index), generation.firstCaveRows));
            assert.ok(Math.abs(columnOf(index) - home) <= 20);
            assert.ok(columnOf(index) < config.baseFirstColumn - 1 || columnOf(index) > config.baseLastColumn + 1);
        }
        for (const { cells } of others) {
            for (const index of cells) assert.ok(rowOf(index) > generation.firstCaveRows[1]);
        }
    }
});

test("shafts link the caves from the first one deep down", () => {
    for (const world of worlds) {
        const { chambers, shafts } = world.layout;
        assert.ok(within(shafts.length, generation.shafts), `${shafts.length} shafts`);
        const system = reach(chambers[0].cells[0], index => rowOf(index) > 0 && world.rock[index] === EMPTY);
        const deepest = Math.max(...[...system].map(rowOf));
        assert.ok(deepest >= 200, `only down to row ${deepest}`);
        const linked = chambers.filter(chamber => system.has(chamber.cells[0])).length;
        assert.ok(linked >= 16, `${linked} chambers linked`);
    }
});

test("no open drop above the deep rows is longer than a safe fall", () => {
    const safe = config.upgrades.shocks[0];
    for (const world of worlds) {
        for (let column = 0; column < columns; column++) {
            let length = 0;
            for (let row = 0; row < rows; row++) {
                const index = row * columns + column;
                length = world.rock[index] === EMPTY && world.fluid[index] !== WATER
                    && world.fluid[index] !== SAND && world.fluid[index] !== SLUMP ? length + 1 : 0;
                const top = row - length + 1;
                assert.ok(length <= safe || top >= generation.deepDropFromRow,
                    `seed ${world.seed}: a drop of ${length} at column ${column}, row ${top}`);
            }
        }
    }
});

test("below them there are deeper drops", () => {
    const deepest = worlds.map(world => {
        let longest = 0;
        for (let column = 0; column < columns; column++) {
            let length = 0;
            for (let row = generation.deepDropFromRow; row < rows; row++) {
                const index = row * columns + column;
                length = world.rock[index] === EMPTY && !world.fluid[index] ? length + 1 : 0;
                longest = Math.max(longest, length);
            }
        }
        return longest;
    });
    assert.ok(deepest.filter(length => length > 7).length > worlds.length / 2);
});

test("water and sand are at rest", () => {
    for (const world of worlds) {
        const fluid = world.fluid.slice();
        const fluids = createFluids();
        wakeAll(fluids, world);
        for (let step = 0; step < 10 && fluids.active.size; step++) {
            stepFluids(fluids, world);
            assert.deepEqual(world.fluid, fluid);
        }
        assert.equal(fluids.active.size, 0);
    }
});

test("there are closed pockets, and pools and sand heaps in the caves", () => {
    let poor = 0;
    for (const world of worlds) {
        const { pockets, chambers, shafts } = world.layout;
        assert.equal(pockets.length, generation.pockets);
        const kinds = pockets.map(cells => world.fluid[cells[0]]);
        assert.ok(Math.abs(kinds.filter(kind => kind === SAND).length - kinds.filter(kind => kind === WATER).length) <= 1);

        for (const cells of pockets) {
            assert.ok(within(cells.length, generation.pocketSize));
            const kind = world.fluid[cells[0]];
            const top = kind === SAND ? generation.sandFromRow : generation.waterFromRow;
            const own = new Set(cells);
            for (const index of cells) {
                assert.equal(world.rock[index], EMPTY);
                assert.equal(world.fluid[index], kind);
                assert.ok(rowOf(index) >= top);
                const around = neighbours(index, true);
                assert.equal(around.length, 8);
                for (const other of around) if (!own.has(other)) assert.notEqual(world.rock[other], EMPTY);
            }
        }

        const caves = [...chambers.flatMap(chamber => chamber.cells), ...shafts.flat()];
        if ([SAND, WATER].some(kind => caves.filter(index => world.fluid[index] === kind).length <= 10)) poor++;
        for (const index of chambers[0].cells) assert.equal(world.fluid[index], 0);
    }
    assert.ok(poor <= 2, `${poor} maps with hardly any`);   // about one map in a hundred
});

test("every map holds the same gems, in plain rock, within their rows", () => {
    const total = config.gems.reduce((sum, gem) => sum + gem.value * gem.count, 0);
    for (const world of worlds) {
        const counts = config.gems.map(() => 0);
        let value = 0;
        world.gem.forEach((id, index) => {
            if (!id) return;
            const gem = config.gems[id - 1];
            counts[id - 1]++;
            value += gem.value;
            assert.ok(within(rowOf(index), [gem.fromRow, gem.toRow]));
            assert.ok(plain.includes(world.rock[index]));
            assert.equal(world.fluid[index], 0);
        });
        assert.deepEqual(counts, config.gems.map(gem => gem.count));
        assert.equal(value, total);

        const loose = world.gem.slice();
        for (const index of world.layout.vaults.flatMap(interior)) loose[index] = 0;
        for (const mineral of [undefined, true]) {
            const sizes = groups(loose).filter(({ value: id }) => config.gems[id - 1].mineral === mineral)
                .map(group => group.cells.length);
            assert.ok(Math.max(...sizes) <= (mineral ? generation.veinCluster : generation.gemCluster)[1]);
            assert.ok(sizes.some(size => size > 1));
        }
    }
});

test("gems are caveGemBias times as likely next to cave air", () => {
    const gems = [0, 0];
    const cells = [0, 0];
    for (const world of worlds) {
        const vaults = new Set([...world.layout.vaults.flatMap(interior),
            ...world.layout.niches]);   // niches are dug after the gems are scattered
        const caveAir = index => rowOf(index) > 0 && world.rock[index] === EMPTY && !world.fluid[index]
            && !vaults.has(index);
        const beside = Array.from(world.rock, (_, index) => neighbours(index).some(caveAir) ? 1 : 0);
        config.gems.forEach(({ fromRow, toRow }, i) => {
            if (fromRow >= upper) return;   // the deep ones have caves of their own
            for (let index = fromRow * columns; index < (toRow + 1) * columns; index++) {
                if (!plain.includes(world.rock[index]) || vaults.has(index)) continue;
                cells[beside[index]]++;
                if (world.gem[index] === i + 1) gems[beside[index]]++;
            }
        });
    }
    const ratio = (gems[1] / cells[1]) / (gems[0] / cells[0]);
    assert.ok(Math.abs(ratio - generation.caveGemBias) < 0.2, `ratio ${ratio}`);
});

test("all the rocks are there, each in its place", () => {
    for (const world of worlds) {
        for (let id = 1; id <= config.rocks.length; id++) assert.ok(world.rock.includes(id), config.rocks[id - 1].key);

        world.rock.forEach((rock, index) => {
            const row = rowOf(index);
            const { fromRow, toRow } = config.rocks[rock - 1] ?? {};
            // Above its own layer, or below it, a ground is only there in the patches of the mix.
            const patched = generation.mix.some(patch => ROCK[patch.rock] === rock && within(row, patch.rows));
            if (!patched && (rock === ROCK.sandstone || rock === ROCK.basalt)) assert.ok(row >= fromRow - generation.borderWave);
            if (!patched && rock === ROCK.soil) assert.ok(row <= toRow + generation.borderWave);
            const lens = generation.lenses.find(({ rock: key }) => ROCK[key] === rock);
            if (lens && row < upper) assert.ok(within(row, lens.rows));
            if (rock === ROCK.loose) assert.ok(within(row, generation.looseRows));
            if (rock === ROCK.crumbly && row < upper) {
                assert.ok([generation.crumblyRows, ...generation.lower.map(band => band.rows)].some(rows => within(row, rows)));
            }
            if (rock === ROCK.granite) assert.ok(row >= generation.graniteFromRow);
        });

        for (const boulder of groups(world.rock.map(rock => rock === ROCK.granite ? 1 : 0))) {
            assert.ok(boulder.cells.length <= generation.graniteSize[1]);
        }
    }
});

test("hazards keep to their rows and places", () => {
    for (const world of worlds) {
        const water = [];
        world.fluid.forEach((fluid, index) => { if (fluid === WATER) water.push(index); });
        const scripted = scriptedIn(world);
        world.rock.forEach((rock, index) => {
            if (!hazards.includes(rock) || scripted.has(index) || rowOf(index) >= upper) return;
            const row = rowOf(index);
            assert.ok(!nearBase(index));
            if (rock === ROCK.gas) assert.ok(row >= generation.gasFromRow);
            if (rock === ROCK.hot) assert.ok(row >= generation.hotFromRow);
            if (rock === ROCK.ice) {
                assert.ok(within(row, generation.iceRows));
                assert.ok(water.some(other => Math.abs(columnOf(other) - columnOf(index)) <= 2
                    && Math.abs(rowOf(other) - row) <= 2), "ice away from water");
            }
            // Rubble is over open space or a pocket, or on other rubble.
            if (rock === ROCK.rubble) {
                const below = world.rock[index + columns];
                assert.ok(below === EMPTY || below === ROCK.rubble, "rubble on solid rock");
            }
        });
    }
});

test("the shallowest example of each hazard stands alone", () => {
    for (const world of worlds) {
        const scripted = scriptedIn(world);
        const natural = (rock, index) => scripted.has(index) || rowOf(index) >= upper ? 0 : rock;
        for (const id of hazards) {
            const patches = groups(world.rock.map((rock, index) => natural(rock, index) === id ? 1 : 0), true);
            const first = patches[0].cells;   // the first found is the shallowest
            const own = new Set(first);
            const bottom = Math.max(...first.map(rowOf));
            for (const patch of patches.slice(1)) {
                assert.ok(patch.cells.every(index => rowOf(index) > bottom), config.rocks[id - 1].key);
            }
            world.rock.forEach((rock, other) => {
                if (!hazards.includes(natural(rock, other)) || own.has(other)) return;
                const close = first.some(index => Math.abs(columnOf(index) - columnOf(other)) <= 4
                    && Math.abs(rowOf(index) - rowOf(other)) <= 4);
                assert.ok(!close, `seed ${world.seed}: ${config.rocks[id - 1].key} not alone`);
            });
        }
    }
});

test("vaults are walled all round with obsidian and hold rubies and diamonds", () => {
    const rich = config.gems.map((gem, i) => ["ruby", "diamond"].includes(gem.key) ? i + 1 : 0).filter(Boolean);
    for (const world of worlds) {
        const { vaults } = world.layout;
        assert.ok(within(vaults.length, generation.vaults));
        const walls = new Set();
        for (const vault of vaults) {
            assert.ok(vault.top >= generation.vaultRows[0] && vault.bottom <= generation.vaultRows[1]);
            const inside = interior(vault);
            for (const index of inside) {
                assert.notEqual(world.rock[index], ROCK.obsidian);
                assert.equal(world.fluid[index], 0);
                for (const other of neighbours(index, true)) {
                    if (inside.includes(other)) continue;
                    assert.equal(world.rock[other], ROCK.obsidian);
                    walls.add(other);
                }
            }
            const held = inside.filter(index => world.gem[index]);
            assert.ok(within(held.length, generation.vaultGems));
            for (const index of held) {
                assert.ok(rich.includes(world.gem[index]));
                assert.ok(plain.includes(world.rock[index]));
            }
            assert.equal(new Set(held.map(index => world.gem[index])).size, 2);
        }
        const scripted = scriptedIn(world);
        world.rock.forEach((rock, index) => {
            if (rock === ROCK.obsidian && !scripted.has(index)) assert.ok(walls.has(index));
        });
    }
});

test("some clay is ready to pour, shut in until it is dug beside", () => {
    for (const world of worlds) {
        const { slumps } = world.layout;
        assert.ok(slumps.length > 30, `${slumps.length} slumps`);
        const cells = slumps.flat();
        for (const index of cells) {
            assert.equal(world.fluid[index], SLUMP);
            assert.ok(!nearBase(index));
        }
        assert.equal(world.fluid.filter(value => value === SLUMP).length, cells.length);
    }
});
