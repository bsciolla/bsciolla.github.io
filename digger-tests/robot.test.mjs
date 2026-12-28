import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, ROCK, SAND, WATER, cellIndex, createWorld } from "../digger/world.js";
import { createRobot, hurt, place, press, release, rescue, stats, update, useKit } from "../digger/robot.js";
import { isRevealed, isVisible, look } from "../digger/fog.js";

// Soil everywhere, a robot at column 10, and helpers to carve cells and let time pass.
function setup(row = 0) {
    const world = createWorld(1);
    const robot = createRobot();
    place(robot, 10, row);
    const at = (column, r) => cellIndex(world, column, r);
    const carve = (column, from, to = from) => {
        for (let r = from; r <= to; r++) world.rock[at(column, r)] = EMPTY;
    };
    const run = ms => {
        for (let time = 0; time < ms; time += 16) update(robot, world, 16);
    };
    const tap = direction => {
        press(robot, direction);
        release(robot, direction);
    };
    return { world, robot, at, carve, run, tap };
}

test("upgrade levels set the robot's abilities", () => {
    const robot = createRobot();
    assert.deepEqual(stats(robot), {
        moveMs: 160, hitMs: 180, cargoSize: 8, maxHull: 100, safeFall: 6, jumpHeight: 2.3,
        burnPerSecond: 8, near: 4, far: 8
    });
});

test("an unsupported robot falls until it lands", () => {
    const { robot, carve, run } = setup();
    carve(10, 1, 4);
    run(2000);
    assert.equal(robot.row, 4);
    assert.equal(robot.hull, 100);
});

test("falls hurt from seven cells on", () => {
    for (const [depth, lost] of [[6, 0], [7, 20], [10, 65], [12, 95]]) {
        const { robot, carve, run } = setup();
        carve(10, 1, depth);
        run(3000);
        assert.equal(robot.row, depth);
        assert.equal(robot.hull, 100 - lost, `${depth} cells`);
    }
});

test("water breaks a fall", () => {
    const { world, robot, at, carve, run } = setup();
    carve(10, 1, 12);
    world.fluid[at(10, 12)] = WATER;
    run(4000);
    assert.equal(robot.row, 12);
    assert.equal(robot.hull, 100);
});

test("holding Up jumps higher than a tap, the same at any frame rate", () => {
    for (const [held, frame, low, high] of [[1000, 4, 2.25, 2.31], [1000, 33, 2.25, 2.31], [16, 16, 0.5, 1.1]]) {
        const { world, robot } = setup();
        update(robot, world, 16);
        press(robot, "up");
        let top = robot.y;
        for (let time = 0; time < 1500; time += frame) {
            if (time >= held) release(robot, "up");
            update(robot, world, frame);
            top = Math.min(top, robot.y);
        }
        assert.ok(0.5 - top >= low && 0.5 - top <= high, `${held} ms rose ${0.5 - top}`);
        assert.equal(robot.y, 0.5);
    }
});

test("a jump and a side key reach a ledge two cells up, not three", () => {
    for (const [ledge, reached] of [[8, true], [7, false]]) {
        const { robot, carve, run } = setup(10);
        carve(10, 5, 10);
        carve(11, 5, ledge);
        run(32);
        press(robot, "right");
        press(robot, "up");
        run(350);
        release(robot, "right");
        run(1000);
        assert.deepEqual([robot.column, robot.row], reached ? [11, ledge] : [10, 10]);
    }
});

test("the robot is not tied to the cells, and runs over a gap of one", () => {
    const { robot, carve, run } = setup();
    carve(12, 1, 8);
    press(robot, "right");
    run(100);
    assert.notEqual(robot.x % 1, 0.5);
    run(700);
    assert.ok(robot.column > 12);
    assert.equal(robot.row, 0);
});

test("walking off an edge drops down", () => {
    const { robot, carve, run } = setup(5);
    carve(10, 5);
    carve(11, 5, 8);
    carve(12, 5, 8);
    press(robot, "right");
    run(250);
    release(robot, "right");
    run(1500);
    assert.equal(robot.row, 8);
});

test("Down lines the robot up with a hole it stands on the edge of", () => {
    const { robot, carve, run } = setup();
    carve(10, 1, 3);
    robot.x = 10.2;
    press(robot, "down");
    run(150);
    release(robot, "down");
    run(1000);
    assert.equal(robot.row, 3);
});

test("Q and Up climb out of a ten deep shaft, and jumping alone does not", () => {
    for (const grip of [true, false]) {
        const { robot, carve, run } = setup(10);
        carve(10, 1, 10);
        robot.grip = grip;
        press(robot, "up");
        run(5000);
        assert.equal(robot.row, grip ? 0 : 10);
    }
});

test("a wall catches a short fall, not a long one", () => {
    const short = setup();
    short.carve(10, 1, 12);
    while (short.robot.row < 4) short.run(16);
    short.robot.grip = true;
    short.run(3000);
    assert.equal(short.robot.row, 4);

    const long = setup();
    long.carve(10, 1, 12);
    while (long.robot.row < 7) long.run(16);
    long.robot.grip = true;
    long.run(3000);
    assert.equal(long.robot.row, 12);
    assert.equal(long.robot.hull, 5);
});

test("drilling upwards needs a second press to jump", () => {
    const { world, robot, at, carve, run } = setup(3);
    carve(10, 3);
    press(robot, "up");
    run(1000);
    assert.equal(world.rock[at(10, 2)], EMPTY);
    assert.equal(robot.row, 3);

    release(robot, "up");
    press(robot, "up");
    run(200);
    assert.equal(robot.row, 2);
});

test("a step onto ice slides to its end, even once the key is let go", () => {
    const { world, robot, at, carve, run } = setup(3);
    for (let column = 10; column <= 18; column++) carve(column, 3);
    for (let column = 11; column <= 16; column++) world.rock[at(column, 4)] = ROCK.ice;
    press(robot, "right");
    run(200);
    release(robot, "right");
    run(3000);
    assert.deepEqual([robot.column, robot.row], [17, 3]);
});

test("obsidian needs the third drill level", () => {
    const { world, robot, at, run } = setup();
    world.rock[at(10, 1)] = ROCK.obsidian;
    press(robot, "down");
    run(5000);
    assert.equal(world.rock[at(10, 1)], ROCK.obsidian);
    assert.equal(robot.events.filter(event => event.type === "blocked").length, 1);

    robot.upgrades.drill = 3;
    run(3000);
    assert.equal(world.rock[at(10, 1)], EMPTY);
});

test("sand takes one hit", () => {
    const { world, robot, at, carve, run } = setup();
    carve(10, 1);
    world.fluid[at(10, 1)] = SAND;
    press(robot, "down");
    run(200);
    assert.equal(world.fluid[at(10, 1)], 0);
});

test("the base is a platform over a hole, until Down is pressed", () => {
    const { robot, carve, run, tap } = setup();
    place(robot, 32, 0);
    carve(32, 1, 3);
    run(1000);
    assert.equal(robot.row, 0);
    press(robot, "down");
    run(100);
    release(robot, "down");
    run(2000);
    assert.equal(robot.row, 3);
});

test("water washes away the cheapest gem", () => {
    const { world, robot, at, carve } = setup(1);
    carve(10, 1);
    world.fluid[at(10, 1)] = WATER;
    robot.cargo = [5, 1];
    update(robot, world, config.washMs);
    assert.deepEqual(robot.cargo, [5]);
});

test("hot rock burns while touched", () => {
    const { world, robot, at, carve, run } = setup(3);
    carve(10, 3);
    world.rock[at(11, 3)] = ROCK.hot;
    run(1000);
    assert.equal(robot.hull, 100);
    robot.x = 10.62;
    run(1000);
    assert.equal(robot.hull, 92);
});

test("a wreck costs a life, the cargo and a fee; a rescue keeps the hull", () => {
    const { world, robot, carve } = setup(20);
    carve(10, 20);
    Object.assign(robot, { money: 100, cargo: [1], hull: 10 });
    hurt(robot, world, 50, "rubble");
    assert.deepEqual([robot.column, robot.row], [32, 0]);
    assert.deepEqual([robot.hull, robot.lives, robot.money, robot.cargo.length], [25, 2, 55, 0]);

    Object.assign(robot, { hull: 60 });
    rescue(robot, world);
    assert.deepEqual([robot.hull, robot.lives, robot.money], [60, 2, 30]);
});

test("without permadeath the lives refill", () => {
    const { world, robot } = setup();
    robot.lives = 1;
    hurt(robot, world, 500, "gas");
    assert.equal(robot.lives, config.lives);
    assert.ok(!robot.events.some(event => event.type === "gameover"));
});

test("a repair kit restores hull, up to the maximum", () => {
    const robot = createRobot();
    Object.assign(robot, { hull: 80, items: { kit: 1, charge: 0 } });
    assert.equal(useKit(robot), true);
    assert.equal(robot.hull, 100);
    assert.equal(useKit(robot), false);
});

test("a new zone pays its bonus once", () => {
    const { robot, carve, run, tap } = setup(20);
    carve(10, 20);
    carve(10, 21);
    run(1000);
    assert.equal(robot.row, 21);
    assert.deepEqual([robot.money, robot.zones, robot.record], [100, 2, 21]);
    tap("up");
    run(1000);
    assert.equal(robot.money, 100);
});

test("sight reaches further along open air than through rock", () => {
    const { world, carve } = setup();
    for (let column = 10; column <= 18; column++) carve(column, 20);
    look(world, 10, 20, 4, 8);
    assert.equal(isRevealed(world, 14, 20), true);
    assert.equal(isVisible(world, 18, 20), true);
    assert.equal(isVisible(world, 10, 26), false);
    look(world, 40, 60, 4, 8);
    assert.equal(isVisible(world, 18, 20), false);
    assert.equal(isRevealed(world, 18, 20), true);
});
