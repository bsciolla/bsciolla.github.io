// The parts fit together: the same imports as main.js (linking fails if one is missing), generated
// maps that survive the fluids and a save, and the whole game played with random keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import {
    createRobot, occupiedCells, place, placeCharge, placeLadder, placePlateau, press, pressJump, release, releaseJump, stats, update, useKit
} from "../digger/robot.js";
import { look } from "../digger/fog.js";
import { generateWorld } from "../digger/generate.js";
import { createFluids, stepFluids, updateFluids, wake, wakeAll } from "../digger/fluids.js";
import { createHazards, notice, updateHazards } from "../digger/hazards.js";
import { createCritters, updateCritters } from "../digger/critters.js";
import { closeIfAway, createMenu, menuKey, repairAll } from "../digger/shop.js";
import { clearSave, loadGame, saveGame } from "../digger/save.js";
import { createRenderer } from "../digger/render.js";
import { createHud } from "../digger/hud.js";
import { EMPTY, FLOOR, SAND, WATER, createWorld, isSolid } from "../digger/world.js";
import { createRng } from "../digger/rng.js";

const count = (world, kind) => world.fluid.filter(value => value === kind).length;

function settle(fluids, world, occupied) {
    for (let step = 0; step < 2000 && fluids.active.size; step++) stepFluids(fluids, world, occupied);
}

function memory() {
    const kept = new Map();
    return {
        getItem: key => kept.get(key) ?? null,
        setItem: (key, value) => kept.set(key, value),
        removeItem: key => kept.delete(key)
    };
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
    look(world, robot.column, robot.row, 4, 8);
    const storage = memory();
    saveGame(storage, world, robot);
    const loaded = loadGame(storage);
    for (const name of ["rock", "gem", "fluid", "hitsDone", "revealed"]) {
        assert.deepEqual(loaded.world[name], world[name], name);
    }
    assert.equal(loaded.robot.column, robot.column);
    clearSave(storage);
    assert.equal(loadGame(storage), null);
});

// Random keys, and now and then a jump elsewhere in the map so that the deep hazards get visited.
// The loop is main.js's, without the screen.
test("random play breaks none of the rules", () => {
    const seen = new Set();
    for (const seed of [11, 12, 13, 14, 15, 16, 17, 18]) {
        const random = createRng(seed);
        const pick = list => list[Math.floor(random() * list.length)];
        const world = generateWorld(seed);
        const robot = createRobot();
        const fluids = createFluids();
        const hazards = createHazards();
        const critters = createCritters();
        const menu = createMenu();
        const storage = memory();
        const open = [];
        for (let index = world.columns; index < world.rock.length; index++) {
            if (!isSolid(world, index)) open.push(index);
        }
        Object.assign(robot, { money: 100000, items: { kit: 3, charge: 5 } });

        for (let frame = 0; frame < 15000; frame++) {
            if (frame % 900 === 450) {
                const index = pick(open.filter(cell => !isSolid(world, cell)));
                place(robot, index % world.columns, Math.floor(index / world.columns));
                robot.upgrades.drill = 5;
                robot.upgrades.claws = 2;
                robot.upgrades.jetpack = 2;
                robot.items.charge = 5;
                robot.items.ladder = 5;
                robot.items.plateau = 5;
            }
            if (random() < 0.08) press(robot, pick(["up", "down", "down", "left", "right"]));
            if (random() < 0.05) release(robot, pick(["up", "down", "left", "right"]));
            
            if (random() < 0.03) pressJump(robot);
            if (random() < 0.05) releaseJump(robot);
            if (random() < 0.004) placeCharge(robot, world);
            if (random() < 0.004) placeLadder(robot, world);
            if (random() < 0.004) placePlateau(robot, world);
            if (random() < 0.002) useKit(robot) || repairAll(robot);
            if (random() < 0.01) menuKey(menu, robot, pick(["Enter", "Escape", "ArrowUp", "ArrowDown", "ArrowLeft"]));
            if (menu.open === "pause") menu.open = null;

            const ms = pick([8, 16, 33, 100]);
            update(robot, world, ms);
            updateCritters(critters, world, ms, robot, hazards);
            updateHazards(hazards, world, ms, robot);
            for (let i = 0; i < robot.events.length; i++) {
                const event = robot.events[i];
                seen.add(event.cause ? `${event.type}:${event.cause}` : event.type);
                if (event.type === "opened") wake(fluids, world, event.index);
                notice(hazards, world, event, robot);
            }
            robot.events.length = 0;
            updateFluids(fluids, world, ms, occupiedCells(robot, world));
            look(world, robot.column, robot.row, stats(robot).near, stats(robot).far);
            closeIfAway(menu, robot);

            assert.ok(occupiedCells(robot, world).every(index => !isSolid(world, index)),
                `seed ${seed} frame ${frame}: inside a solid cell`);
            assert.ok(Number.isFinite(robot.x + robot.y + robot.vx + robot.vy));
            assert.ok(robot.hull > 0 && robot.hull <= stats(robot).maxHull, `hull ${robot.hull}`);
            assert.ok(robot.lives >= 1 && robot.money >= 0 && robot.cargo.length <= stats(robot).cargoSize);
            if (frame % 3000 === 2999) {
                saveGame(storage, world, robot);
                assert.ok(loadGame(storage), `seed ${seed} frame ${frame}: the save can't be loaded`);
            }
        }
        const bottom = createWorld(seed).rock.length - world.columns;
        assert.ok(world.rock.slice(bottom).every(rock => rock === FLOOR));
    }
    // The run went far enough to mean something.
    for (const happening of ["broke", "landed", "washed", "rescued", "exploded:charge", "exploded:gas",
        "hurt:charge", "hurt:earth", "hurt:fall", "buried", "hurt:gas", "hurt:heat", "hurt:rubble"]) {
        assert.ok(seen.has(happening), happening);
    }
});

test("main.js's screen modules load without a screen", () => {
    assert.equal(typeof createRenderer, "function");
    assert.equal(typeof createHud, "function");
    assert.equal(config.lives, 3);
});
