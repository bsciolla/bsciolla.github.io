import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, OIL, ROCK, WATER, cellIndex, createWorld, liftAt, liftNear, mineAt } from "../digger/world.js";
import { createRobot, place, press, pressJump, release, releaseJump, rideLift, stats, update } from "../digger/robot.js";
import { createFluids, stepFluids, wakeAll } from "../digger/fluids.js";
import { generateWorld } from "../digger/generate.js";
import { layPlaces } from "../digger/layouts.js";
import { loadGame, saveGame } from "../digger/save.js";

const worlds = [0, 1, 2, 3, 4].map(seed => generateWorld(seed));
const { columns, mines, lifts, rows } = config;

// What share of the cells of a mine pass a check.
function share(world, n, passes) {
    const from = mines[n].fromRow + 4;
    const to = (mines[n + 1]?.fromRow ?? rows - 1) - 4;
    let count = 0;
    for (let index = from * columns; index < to * columns; index++) if (passes(index)) count++;
    return count / ((to - from) * columns);
}

test("five mines lie under the basalt, each with its ground, its dangers and its ores", () => {
    const [drowned, frozen, oil, shattered, dark] = [0, 1, 2, 3, 4];
    for (const world of worlds) {
        // Each mine is still mostly of its own ground, however much is dug or laid into it.
        mines.forEach(({ rock }, n) => {
            const of = id => share(world, n, i => world.rock[i] === id);
            const own = of(ROCK[rock]);
            assert.ok(own > 0.2 && Object.values(ROCK).every(id => !id || id === ROCK[rock] || of(id) < own), rock);
        });
        const water = n => share(world, n, i => world.fluid[i] === WATER);
        const petrol = n => share(world, n, i => world.fluid[i] === OIL);
        const ice = n => share(world, n, i => world.rock[i] === ROCK.ice);
        const cracked = n => share(world, n, i => world.crack[i] > 0);
        assert.ok(water(drowned) > 4 * water(oil) && water(drowned) > 0.05, "drowned");
        assert.ok(ice(frozen) > 0.03 && !ice(oil), "frozen");
        assert.ok(petrol(oil) > 0.05 && !petrol(frozen), "oil");
        assert.ok(cracked(shattered) > 2 * cracked(frozen), "shattered");
        assert.ok(mineAt(mines[dark].fromRow + 5).lamp < 1);
    }
});

test("the deep mines are at rest, and no petroleum touches hot rock", () => {
    for (const world of worlds) {
        const fluid = world.fluid.slice();
        const fluids = createFluids();
        wakeAll(fluids, world);
        for (let step = 0; step < 5; step++) stepFluids(fluids, world);
        assert.deepEqual(world.fluid, fluid);
        world.fluid.forEach((kind, index) => {
            if (kind !== OIL) return;
            for (const step of [-1, 1, -columns, columns]) assert.notEqual(world.rock[index + step], ROCK.hot);
        });
    }
});

test("every lift station is an open room, and stays so when rooms are laid", () => {
    for (const world of worlds) {
        layPlaces(world, world.rows);
        for (const row of lifts) {
            for (let column = config.baseFirstColumn; column <= config.baseLastColumn; column++) {
                const index = cellIndex(world, column, row);
                assert.deepEqual([world.rock[index], world.fluid[index], liftAt(column, row) > 0], [EMPTY, 0, true]);
            }
        }
        assert.ok(world.places.some(({ top }) => top > mines[0].fromRow), "rooms in the deep mines too");
    }
});

test("a station reached recharges, and rides to the base and back", () => {
    const world = createWorld(1);
    const row = lifts[1];
    for (let y = row - 3; y <= row; y++) world.rock[cellIndex(world, 32, y)] = EMPTY;
    const robot = createRobot();
    assert.equal(rideLift(robot, world), false, "none reached yet");
    robot.upgrades.laser = 1;
    robot.laserUsed = 3;
    place(robot, 32, row - 2);
    update(robot, world, 1000);
    assert.deepEqual([robot.row, robot.lift, robot.laserUsed, robot.hull], [row, 2, 0, 100]);
    assert.ok(robot.events.some(event => event.type === "station"));

    assert.ok(rideLift(robot, world));
    update(robot, world, 50);
    assert.deepEqual([robot.row, robot.atBase], [0, true]);
    assert.ok(rideLift(robot, world));
    update(robot, world, 300);
    assert.deepEqual([robot.column, robot.row], [32, row]);

    const store = new Map();
    const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
    saveGame(storage, world, robot);
    assert.equal(loadGame(storage).robot.lift, 2);
});

test("near a station's depth, and not in it, there is one to point to", () => {
    const reach = config.liftPointerRows;
    assert.equal(liftNear(5, lifts[0] - reach), lifts[0]);
    assert.equal(liftNear(5, lifts[0]), lifts[0], "level with it, but to the side");
    assert.equal(liftNear(config.baseFirstColumn, lifts[0]), null, "in it");
    assert.equal(liftNear(5, lifts[0] - reach - 1), null);
});

test("the lamp reaches less far in the dark", () => {
    const robot = createRobot();
    const { near, far } = stats(robot);
    robot.row = mines.at(-1).fromRow + 10;
    assert.ok(stats(robot).near < near && stats(robot).far < far);
});

test("running builds up, and turning back skids", () => {
    const world = createWorld();
    const robot = createRobot();
    const top = 1000 / config.upgrades.motors[0];
    press(robot, "right");
    update(robot, world, config.physics.accelMs / 2);
    assert.ok(Math.abs(robot.vx - top / 2) < 0.2, String(robot.vx));
    update(robot, world, 500);
    assert.ok(Math.abs(robot.vx - top) < 1e-6);
    release(robot, "right");
    press(robot, "left");
    update(robot, world, config.physics.turnMs / 2);
    assert.ok(robot.vx > 0 && robot.vx < top);
});

// A pit two cells wide, ten deep, with the robot at its top.
function pit() {
    const world = createWorld();
    for (let row = 1; row <= 12; row++) {
        for (const column of [10, 11]) world.rock[cellIndex(world, column, row)] = EMPTY;
    }
    const robot = createRobot();
    place(robot, 10, 2);
    return { world, robot };
}

test("a wall does not slow a fall until the claws are bought", () => {
    const { world, robot } = pit();
    press(robot, "left");
    update(robot, world, 600);
    assert.ok(!robot.sliding && robot.vy > config.physics.slideSpeed, String(robot.vy));
});

test("with it, holding into a wall slides down it slowly, and lands unhurt", () => {
    const { world, robot } = pit();
    robot.upgrades.claws = 5;
    robot.gripMs = Infinity;
    press(robot, "left");
    update(robot, world, 600);
    assert.ok(robot.sliding && robot.vy <= config.physics.slideSpeed + 1e-6, String(robot.vy));
    update(robot, world, 4000);
    assert.deepEqual([robot.row, robot.hull], [12, 100]);
});

test("with it, D kicks off one wall and then off the other", () => {
    const { world, robot } = pit();
    robot.upgrades.claws = 5;
    press(robot, "left");
    update(robot, world, 400);
    pressJump(robot);
    update(robot, world, 30);
    assert.ok(robot.vx > 0 && robot.vy < 0, "away and up");
    releaseJump(robot);
    release(robot, "left");
    press(robot, "right");
    update(robot, world, 400);
    pressJump(robot);
    update(robot, world, 30);
    assert.ok(robot.vx < 0 && robot.vy < 0, "a second kick");
});
