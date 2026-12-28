import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { createWorld } from "../digger/world.js";
import { createRobot, press, release, update } from "../digger/robot.js";
import { cameraOffset } from "../digger/render.js";

test("a held key moves one cell per moveMs and stops on release", () => {
    const world = createWorld();
    const robot = createRobot();
    press(robot, "right");
    update(robot, world, config.upgrades.motors[0] * 3);
    assert.equal(robot.column, 35);

    release(robot, "right");
    update(robot, world, config.upgrades.motors[0] * 3);
    assert.equal(robot.column, 35);
});

test("a tap during a move is remembered", () => {
    const world = createWorld();
    const robot = createRobot();
    press(robot, "right");
    update(robot, world, config.upgrades.motors[0] / 2);
    press(robot, "left");
    release(robot, "left");
    release(robot, "right");
    update(robot, world, config.upgrades.motors[0] / 2);
    assert.equal(robot.column, 33);

    update(robot, world, config.upgrades.motors[0]);
    assert.equal(robot.column, 32);
});

test("the robot stays inside the map", () => {
    const world = createWorld();
    const robot = createRobot();
    press(robot, "up");
    update(robot, world, 1000);
    assert.equal(robot.row, 0);

    press(robot, "left");
    update(robot, world, config.upgrades.motors[0] * 100);
    assert.equal(robot.column, 0);
});

test("the camera follows but stops at the map edges", () => {
    assert.equal(cameraOffset(0, 800, 3072), 0);
    assert.equal(cameraOffset(1000, 800, 3072), 600);
    assert.equal(cameraOffset(3072, 800, 3072), 2272);
});
