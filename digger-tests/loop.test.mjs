import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, cellIndex, createWorld } from "../digger/world.js";
import { createRobot, place, press, release, update } from "../digger/robot.js";

const AMETHYST = 2;

// A robot on the surface, away from the base, above a one-hit cell holding `gem`.
function setup(gem) {
    const world = createWorld(1);
    const robot = createRobot();
    place(robot, 10, 0);
    const below = cellIndex(world, robot.column, 1);
    world.gem[below] = gem;
    return { world, robot, below };
}

test("breaking a gem cell loads the gem", () => {
    const { world, robot, below } = setup(AMETHYST);
    press(robot, "down");
    update(robot, world, config.upgrades.drill[0]);
    assert.deepEqual(robot.cargo, [AMETHYST]);
    assert.equal(world.gem[below], 0);
});

test("with full cargo a gem cell refuses, plain rock still breaks", () => {
    const { world, robot, below } = setup(AMETHYST);
    robot.cargo = Array(config.upgrades.cargo[0]).fill(1);
    press(robot, "down");
    update(robot, world, 5000);
    assert.equal(world.rock[below], 1);
    assert.equal(world.hitsDone[below], 0);
    assert.equal(world.gem[below], AMETHYST);
    assert.ok(robot.flashMs > 0);

    release(robot, "down");
    update(robot, world, config.flashMs);
    assert.equal(robot.flashMs, 0);

    world.gem[below] = 0;
    press(robot, "down");
    update(robot, world, config.upgrades.drill[0]);
    assert.equal(world.rock[below], EMPTY);
    assert.equal(robot.cargo.length, config.upgrades.cargo[0]);
});

test("entering the base sells the cargo", () => {
    const world = createWorld(1);
    const robot = createRobot();
    place(robot, config.baseFirstColumn - 1, 0);
    update(robot, world, 16);
    robot.cargo = [1, 5];   // quartz and diamond
    press(robot, "right");
    update(robot, world, 2 * config.upgrades.motors[0]);
    assert.equal(robot.money, config.gems[0].value + config.gems[4].value);
    assert.deepEqual(robot.cargo, []);
});
