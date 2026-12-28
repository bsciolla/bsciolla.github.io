import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { createRng, rollHits } from "../digger/rng.js";
import { EMPTY, FLOOR, cellIndex, createWorld, damage } from "../digger/world.js";
import { createRobot, press, release, update } from "../digger/robot.js";

// A robot on the surface above a soil cell that takes exactly `hits` hits.
function setup(hits) {
    const world = createWorld(1);
    const robot = createRobot();
    const below = cellIndex(world, robot.column, 1);
    world.hitsNeeded[below] = hits;
    return { world, robot, below };
}

test("hits stay between 1 and three times lambda", () => {
    assert.equal(rollHits(11, () => 0), 1);
    assert.equal(rollHits(11, () => 0.99), 33);

    const random = createRng(7);
    for (const { hardness } of config.rocks) {
        for (let i = 0; i < 1000; i++) {
            const hits = rollHits(hardness, random);
            assert.ok(Number.isInteger(hits) && hits >= 1 && hits <= 3 * hardness);
        }
    }
});

test("a rock breaks after its hits, then the robot moves in", () => {
    const { world, robot, below } = setup(3);
    press(robot, "down");
    update(robot, world, config.upgrades.drill[0] * 3 - 1);
    assert.equal(world.rock[below], 1);
    assert.equal(world.hitsDone[below], 2);

    update(robot, world, 1);
    assert.equal(world.rock[below], EMPTY);

    release(robot, "down");
    update(robot, world, config.upgrades.motors[0]);
    assert.equal(robot.row, 1);
});

test("damage and the draw stay with the cell after letting go", () => {
    const { world, robot, below } = setup(3);
    press(robot, "down");
    update(robot, world, config.upgrades.drill[0] * 2);
    release(robot, "down");
    update(robot, world, 1000);
    assert.equal(world.hitsDone[below], 2);
    assert.equal(world.hitsNeeded[below], 3);

    press(robot, "down");
    update(robot, world, config.upgrades.drill[0]);
    assert.equal(world.rock[below], EMPTY);
});

test("the floor can't be broken", () => {
    const world = createWorld(1);
    const robot = createRobot();
    robot.row = config.rows - 2;
    world.rock[cellIndex(world, robot.column, robot.row)] = EMPTY;
    press(robot, "down");
    update(robot, world, 60000);
    assert.equal(robot.row, config.rows - 2);
    assert.equal(world.rock[cellIndex(world, robot.column, config.rows - 1)], FLOOR);
});

test("a rock darkens with each hit, whatever its draw", () => {
    const world = createWorld(1);
    const index = cellIndex(world, 0, 1);
    assert.equal(damage(world, index), 0);

    world.hitsDone[index] = 1;
    const once = damage(world, index);
    world.hitsNeeded[index] = 3;
    assert.equal(damage(world, index), once);

    world.hitsDone[index] = 2;
    assert.ok(damage(world, index) > once && damage(world, index) < 1);
});
