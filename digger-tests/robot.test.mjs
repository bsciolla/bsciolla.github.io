import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, SAND, WATER, cellIndex, createWorld } from "../digger/world.js";
import { createRobot, occupiedCells, press, stats, update } from "../digger/robot.js";
import { inSight, isRevealed, reveal } from "../digger/fog.js";

// A robot at column 10 with an empty cell below it.
function setup() {
    const world = createWorld(1);
    const robot = createRobot();
    robot.column = 10;
    const below = cellIndex(world, 10, 1);
    world.rock[below] = EMPTY;
    return { world, robot, below };
}

test("upgrade levels set the robot's abilities", () => {
    const robot = createRobot();
    assert.deepEqual(stats(robot), { moveMs: 160, hitMs: 180, cargoSize: 8 });
    robot.upgrades = { motors: 5, drill: 5, cargo: 5 };
    assert.deepEqual(stats(robot), { moveMs: 80, hitMs: 70, cargoSize: 30 });
});

test("moving into water takes twice as long", () => {
    const { world, robot, below } = setup();
    world.fluid[below] = WATER;
    press(robot, "down");
    update(robot, world, stats(robot).moveMs);
    assert.equal(robot.row, 0);
    update(robot, world, stats(robot).moveMs);
    assert.equal(robot.row, 1);
});

test("water washes away the cheapest gem, then there is nothing left to lose", () => {
    const { world, robot, below } = setup();
    world.fluid[below] = WATER;
    robot.row = 1;
    robot.cargo = [5, 1];
    update(robot, world, config.washMs - 1);
    assert.deepEqual(robot.cargo, [5, 1]);
    update(robot, world, 1);
    assert.deepEqual(robot.cargo, [5]);
    update(robot, world, config.washMs * 3);
    assert.deepEqual(robot.cargo, []);
});

test("sand takes one hit, and the drill reports what happened", () => {
    const { world, robot, below } = setup();
    world.fluid[below] = SAND;
    press(robot, "down");
    update(robot, world, stats(robot).hitMs);
    assert.equal(world.fluid[below], 0);
    assert.deepEqual(robot.events, [{ type: "broke", index: below, material: "sand" }, { type: "opened", index: below }]);
});

test("the robot holds both cells while moving and frees the one it leaves", () => {
    const { world, robot, below } = setup();
    const start = cellIndex(world, 10, 0);
    press(robot, "down");
    update(robot, world, 1);
    assert.deepEqual(occupiedCells(robot, world), [start, below]);
    update(robot, world, stats(robot).moveMs);
    assert.deepEqual(robot.events[0], { type: "opened", index: start });
});

test("the fog lifts around the robot and stays lifted", () => {
    const world = createWorld(1);
    assert.equal(isRevealed(world, 0, 0), true);
    assert.equal(isRevealed(world, 10, 20), false);
    reveal(world, 10, 20);
    assert.equal(isRevealed(world, 10 + config.sightRadius, 20), true);
    assert.equal(isRevealed(world, 10 + config.sightRadius + 1, 20), false);
    assert.equal(inSight(10 + config.sightRadius, 20 + config.sightRadius, 10, 20), false);
    reveal(world, 50, 60);
    assert.equal(isRevealed(world, 10, 20), true);
});
