import { test } from "node:test";
import assert from "node:assert/strict";
import { EMPTY, LADDER, ROCK, WATER, cellIndex, createWorld } from "../digger/world.js";
import { createRobot } from "../digger/robot.js";
import { tapKeys, upKey, viewFor } from "../digger/touch.js";

test("up drills what is just above, climbs or swims, and otherwise jumps", () => {
    const world = createWorld(1);
    const robot = createRobot();
    Object.assign(robot, { column: 10, row: 5 });
    const here = cellIndex(world, 10, 5);
    world.rock[here] = world.rock[here - world.columns] = EMPTY;
    assert.equal(upKey(robot, world), "d");
    world.rock[here - world.columns] = ROCK.soil;
    assert.equal(upKey(robot, world), "ArrowUp");
    world.rock[here - world.columns] = EMPTY;
    world.built[here] = LADDER;
    assert.equal(upKey(robot, world), "ArrowUp");
    world.built[here] = 0;
    world.fluid[here] = WATER;
    assert.equal(upKey(robot, world), "ArrowUp");
});

test("a press stands for the arrows towards it", () => {
    assert.deepEqual(tapKeys(80, 0, "d"), ["ArrowRight"]);
    assert.deepEqual(tapKeys(-80, 30, "d"), ["ArrowLeft"]);
    assert.deepEqual(tapKeys(0, 80, "d"), ["ArrowDown"]);
    assert.deepEqual(tapKeys(10, -80, "d"), ["d"]);
    assert.deepEqual(tapKeys(10, -80, "ArrowUp"), ["ArrowUp"]);
    assert.deepEqual(tapKeys(70, -60, "d"), ["ArrowRight", "d"]);
});

test("a phone gets a view of its own shape, a big screen the usual one", () => {
    assert.equal(viewFor(1400, 900, false), null);
    const upright = viewFor(390, 844, true);
    assert.ok(upright.viewWidth === 440 && upright.viewHeight > upright.viewWidth && upright.hudHeight === 56);
    const flat = viewFor(844, 390, true);
    assert.ok(flat.viewWidth > flat.viewHeight + flat.hudHeight);
});
