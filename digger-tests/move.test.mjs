import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { createWorld } from "../digger/world.js";
import { createRobot, press, release, update } from "../digger/robot.js";
import { cameraOffset } from "../digger/render.js";

test("a held key runs at a cell per moveMs, and letting go stops soon", () => {
    const world = createWorld();
    const robot = createRobot();
    press(robot, "right");
    update(robot, world, 200);
    const from = robot.x;
    update(robot, world, config.upgrades.motors[0] * 3);
    assert.ok(Math.abs(robot.x - from - 3) < 0.01);

    release(robot, "right");
    const stop = robot.x;
    update(robot, world, 1000);
    assert.ok(robot.x > stop && robot.x < stop + 0.5);
});

test("the robot stays inside the map", () => {
    const world = createWorld();
    const robot = createRobot();
    press(robot, "left");
    update(robot, world, config.upgrades.motors[0] * 100);
    assert.equal(robot.column, 0);
});

test("the camera follows but stops at the map edges", () => {
    assert.equal(cameraOffset(0, 800, 3072), 0);
    assert.equal(cameraOffset(1000, 800, 3072), 600);
    assert.equal(cameraOffset(3072, 800, 3072), 2272);
});
