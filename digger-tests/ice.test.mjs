import test from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, ROCK, WATER, cellIndex, createWorld } from "../digger/world.js";
import { createRobot, update } from "../digger/robot.js";
import { createHazards, updateHazards } from "../digger/hazards.js";
import { createTalk, showFind, talkKey, talking } from "../digger/folk.js";

// A robot standing on a floor, in an open gallery.
function gallery(floor = 10) {
    const world = createWorld(1);
    world.rock.fill(ROCK.sandstone, world.columns);
    const at = (column, row) => cellIndex(world, column, row);
    for (let row = floor - 6; row <= floor; row++) for (let column = 5; column < 20; column++) world.rock[at(column, row)] = EMPTY;
    const robot = createRobot();
    Object.assign(robot, { x: 10.5, y: floor + 0.5, column: 10, row: floor, peak: floor + 0.5, standing: true, atBase: false });
    const hazards = createHazards();
    const run = ms => {
        for (let t = 0; t < ms; t += 20) {
            update(robot, world, 20);
            updateHazards(hazards, world, 20, robot);
            robot.events.length = 0;
        }
    };
    return { world, robot, hazards, at, run };
}

test("an icicle drops on whoever stands under it, and shatters", () => {
    const { world, robot, at, run } = gallery();
    world.rock[at(10, 4)] = ROCK.icicle;
    const hull = robot.hull;
    run(2000);
    assert.equal(robot.hull, hull - config.icicle.damage);
    assert.ok(!world.rock.includes(ROCK.icicle));
});

test("thin ice gives way under the robot", () => {
    const { world, robot, at, run } = gallery();
    world.rock[at(10, 11)] = ROCK.thinice;
    world.rock[at(10, 12)] = EMPTY;
    run(200);
    assert.equal(world.rock[at(10, 11)], ROCK.thinice);
    run(1500);
    assert.equal(world.rock[at(10, 11)], EMPTY);
    assert.equal(robot.row, 12);
});

test("water with ice around it freezes the hull, in the Frozen Deep only", () => {
    const shallow = gallery();
    shallow.world.fluid[shallow.at(10, 10)] = WATER;
    shallow.world.rock[shallow.at(10, 11)] = ROCK.ice;
    const whole = shallow.robot.hull;
    shallow.run(2000);
    assert.equal(shallow.robot.hull, whole);

    const floor = config.chillFromRow + 10;
    const { world, robot, at, run } = gallery(floor);
    world.fluid[at(10, floor)] = WATER;
    const hull = robot.hull;
    run(1000);
    assert.equal(robot.hull, hull);
    world.rock[at(10, floor + 1)] = ROCK.permafrost;
    run(1000);
    assert.ok(robot.hull <= hull - config.chillPerSecond + 1);
});

test("a curio on show holds the game until it is dismissed", () => {
    const talk = createTalk();
    showFind(talk, 1);
    assert.ok(talking(talk));
    assert.equal(talkKey(talk, createRobot(), createWorld(1), "d"), false);
    assert.equal(talkKey(talk, createRobot(), createWorld(1), "Enter"), true);
    assert.ok(!talking(talk));
});
