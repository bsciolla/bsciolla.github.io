// The parts fit together: the same imports as main.js (linking fails if one is missing), and a
// generated map that survives the fluids and a save.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRobot, occupiedCells, update } from "../digger/robot.js";
import { reveal } from "../digger/fog.js";
import { generateWorld } from "../digger/generate.js";
import { createFluids, stepFluids, updateFluids, wake, wakeAll } from "../digger/fluids.js";
import { closeIfAway, createShop, shopKey } from "../digger/shop.js";
import { clearSave, loadGame, saveGame } from "../digger/save.js";
import { createRenderer } from "../digger/render.js";
import { createHud } from "../digger/hud.js";
import { EMPTY, FLOOR, SAND, WATER } from "../digger/world.js";

const count = (world, kind) => world.fluid.filter(value => value === kind).length;

function settle(fluids, world, occupied) {
    for (let step = 0; step < 2000 && fluids.active.size; step++) stepFluids(fluids, world, occupied);
}

test("a new map is perfectly still until it is dug into", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
        const world = generateWorld(seed);
        const before = world.fluid.slice();
        const fluids = createFluids();
        wakeAll(fluids, world);
        settle(fluids, world, occupiedCells(createRobot(), world));
        assert.deepEqual(world.fluid, before);
        assert.equal(fluids.active.size, 0);
    }
});

test("opening up every pocket moves the fluids without losing a cell", () => {
    const world = generateWorld(6);
    const sand = count(world, SAND);
    const water = count(world, WATER);
    const fluids = createFluids();
    // Tunnel through every other row.
    world.rock.forEach((rock, index) => {
        const row = Math.floor(index / world.columns);
        if (rock !== FLOOR && row % 2 === 0) world.rock[index] = EMPTY;
    });
    wakeAll(fluids, world);
    settle(fluids, world, []);
    assert.equal(fluids.active.size, 0);
    assert.equal(count(world, SAND), sand);
    assert.equal(count(world, WATER), water);
    world.fluid.forEach((fluid, index) => assert.ok(!fluid || world.rock[index] === EMPTY));
});

test("a generated game survives a save", () => {
    const world = generateWorld(7);
    const robot = createRobot();
    reveal(world, robot.column, robot.row);
    const kept = new Map();
    const storage = {
        getItem: key => kept.get(key) ?? null,
        setItem: (key, value) => kept.set(key, value),
        removeItem: key => kept.delete(key)
    };
    saveGame(storage, world, robot);
    const loaded = loadGame(storage);
    for (const name of ["rock", "gem", "fluid", "hitsNeeded", "hitsDone", "revealed"]) {
        assert.deepEqual(loaded.world[name], world[name], name);
    }
    assert.equal(loaded.robot.column, robot.column);
    clearSave(storage);
    assert.equal(loadGame(storage), null);
});
