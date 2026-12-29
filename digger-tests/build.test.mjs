import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, LADDER, PLATEAU, cellIndex, createWorld, isBuilt } from "../digger/world.js";
import { createRobot, place, placeLadder, placePlateau, press, release, update } from "../digger/robot.js";

const column = 10;

// Soil with a shaft in one column, from `top` to `bottom`, and a robot in it with one of each.
function shaft(top, bottom, row) {
    const world = createWorld(1);
    for (let y = top; y <= bottom; y++) world.rock[cellIndex(world, column, y)] = EMPTY;
    const robot = createRobot();
    place(robot, column, row);
    Object.assign(robot.items, { ladder: 1, plateau: 1 });
    return { world, robot };
}

function hold(robot, world, key, ms) {
    press(robot, key);
    update(robot, world, ms);
    release(robot, key);
}

test("a ladder is 10 cells long at most, and holds the robot, which climbs it", () => {
    const { world, robot } = shaft(5, 30, 20);
    assert.equal(placeLadder(robot, world), true);
    for (let y = 1; y <= 40; y++) assert.equal(isBuilt(world, column, y, LADDER), y >= 15 && y <= 24, `row ${y}`);
    assert.equal(robot.items.ladder, 0);

    update(robot, world, 1000);
    assert.equal(robot.row, 20, "it doesn't fall");
    hold(robot, world, "up", 1000);
    assert.ok(robot.row < 17);
    const high = robot.row;
    hold(robot, world, "down", 1500);
    assert.ok(robot.row > high + 4);
    assert.equal(robot.hull, config.upgrades.hull[0]);
});

test("from a ladder it drills sideways, and upwards, the ladder following", () => {
    for (const key of ["left", "right"]) {
        const { world, robot } = shaft(5, 30, 20);
        placeLadder(robot, world);
        hold(robot, world, key, 400);
        assert.equal(world.rock[cellIndex(world, column + (key === "left" ? -1 : 1), 20)], EMPTY, key);
    }
    const { world, robot } = shaft(5, 8, 5);
    placeLadder(robot, world);
    hold(robot, world, "up", 2000);
    assert.ok(robot.row < 3, `row ${robot.row}`);
    assert.ok(isBuilt(world, column, robot.row, LADDER));
});

test("a ladder up to the surface ends level with the ground", () => {
    const { world, robot } = shaft(1, 8, 8);
    world.rock[cellIndex(world, column, 0)] = EMPTY;
    placeLadder(robot, world);
    hold(robot, world, "up", 5000);
    assert.equal(robot.y, 0.5);
});

test("a plateau runs along the tunnel, holds the robot, and lets it down", () => {
    const { world, robot } = shaft(5, 30, 20);
    for (const x of [8, 9, 11]) world.rock[cellIndex(world, x, 20)] = EMPTY;
    assert.equal(placePlateau(robot, world), true);
    for (const x of [8, 9, 10, 11]) assert.ok(isBuilt(world, x, 20, PLATEAU), `column ${x}`);
    assert.ok(!isBuilt(world, 7, 20, PLATEAU) && !isBuilt(world, 12, 20, PLATEAU));

    update(robot, world, 1000);
    assert.equal(robot.row, 20);
    assert.equal(robot.standing, true);
    hold(robot, world, "down", 600);
    assert.ok(robot.row > 20);
});

test("nothing is used up where there is one already", () => {
    const { world, robot } = shaft(15, 22, 20);
    placeLadder(robot, world);
    robot.items.ladder = 1;
    assert.equal(placeLadder(robot, world), false);
    assert.equal(robot.items.ladder, 1);
});

test("a ladder catches a long fall, and a plateau cushions it", () => {
    for (const lay of [placeLadder, placePlateau]) {
        const { world, robot } = shaft(5, 60, 50);
        const lid = cellIndex(world, column, 29);   // so that the ladder stops short of the top
        world.rock[lid] = 1;
        lay(robot, world);
        world.rock[lid] = EMPTY;
        place(robot, column, 5);
        update(robot, world, 6000);
        assert.ok(robot.row > 5 && robot.row <= 60, `row ${robot.row}`);
        assert.equal(robot.hull, config.upgrades.hull[0], lay.name);
    }
    const { world, robot } = shaft(5, 60, 5);
    update(robot, world, 6000);
    assert.ok(robot.hull < config.upgrades.hull[0], "without either, it hurts");
});

test("a ladder at the bottom goes all the way up its 10 cells, and another one carries it on", () => {
    const { world, robot } = shaft(5, 30, 30);
    const rows = () => Array.from({ length: 40 }, (_, y) => y).filter(y => isBuilt(world, column, y, LADDER));
    placeLadder(robot, world);
    assert.deepEqual([rows()[0], rows().length], [21, 10]);
    robot.items.ladder = 1;
    assert.equal(placeLadder(robot, world), true);
    assert.deepEqual([rows()[0], rows().length], [11, 20]);
});

test("a plateau is 10 cells wide at most", () => {
    const { world, robot } = shaft(5, 30, 20);
    for (let x = 1; x < 40; x++) world.rock[cellIndex(world, x, 20)] = EMPTY;
    placePlateau(robot, world);
    assert.equal(world.built.filter(value => value & PLATEAU).length, 10);
});
