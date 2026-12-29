import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, ROCK, SAND, WATER, cellIndex, createWorld } from "../digger/world.js";
import { createRobot, hurt, place, press, pressJump, release, releaseJump, rescue, stats, update, useKit } from "../digger/robot.js";
import { isRevealed, isVisible, look } from "../digger/fog.js";

// Soil everywhere, a robot at column 10, and helpers to carve cells and let time pass.
function setup(row = 0) {
    const world = createWorld(1);
    const robot = createRobot();
    robot.upgrades.claws = 5;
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
        moveMs: 160, hitMs: 180, cargoSize: 12, maxHull: 100, safeFall: 6, jumpHeight: 2.3, gripTime: 0, jetTime: 0,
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

test("holding D jumps higher than a tap, the same at any frame rate", () => {
    for (const [held, frame, low, high] of [[1000, 4, 2.25, 2.31], [1000, 33, 2.25, 2.31], [16, 16, 0.5, 1.1]]) {
        const { world, robot } = setup();
        update(robot, world, 16);
        pressJump(robot);
        let top = robot.y;
        for (let time = 0; time < 1500; time += frame) {
            if (time >= held) releaseJump(robot);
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
        pressJump(robot);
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
    short.robot.gripMs = config.upgrades.claws[5];
    while (short.robot.row < 4) short.run(16);
    short.robot.grip = true;
    short.run(3000);
    assert.equal(short.robot.row, 4);

    const long = setup();
    long.carve(10, 1, 12);
    long.robot.gripMs = config.upgrades.claws[5];
    while (long.robot.row < 7) long.run(16);
    long.robot.grip = true;
    long.run(3000);
    assert.equal(long.robot.row, 12);
    assert.equal(long.robot.hull, 5);
});

test("Up drills but never jumps, D jumps but never drills", () => {
    const { world, robot, at, carve, run } = setup(3);
    carve(10, 3);
    pressJump(robot);
    run(1000);
    assert.equal(world.rock[at(10, 2)], ROCK.soil);
    releaseJump(robot);

    press(robot, "up");
    run(1000);
    assert.equal(world.rock[at(10, 2)], EMPTY);
    assert.equal(robot.y, 3.5);
    release(robot, "up");
    press(robot, "up");
    run(200);
    assert.equal(robot.y, 3.5);

    pressJump(robot);
    run(150);
    assert.equal(robot.row, 2);
});

test("D jumps off a gripped wall, which is caught again higher up", () => {
    const { robot, carve, run } = setup(10);
    carve(10, 1, 10);
    robot.grip = true;
    pressJump(robot);
    run(1000);
    const first = robot.y;
    assert.ok(robot.clinging && first < 8.5);
    pressJump(robot);
    run(1000);
    assert.ok(robot.clinging && robot.y < first - 2);
});

test("nothing is drilled while Q is held, on a wall or on the ground", () => {
    for (const key of ["left", "right", "up", "down"]) {
        for (const shaft of [6, 10]) {   // the first cell of the shaft: high above, or right overhead
            const { world, robot, carve, run } = setup(10);
            carve(10, shaft, 10);
            const before = world.rock.slice();
            robot.grip = true;
            press(robot, "up");
            run(400);
            release(robot, "up");
            press(robot, key);
            run(4000);
            assert.deepEqual(world.rock, before, key);
            assert.ok(world.hitsDone.every(hits => hits === 0), key);

            if (key === "up" && shaft === 6) continue;   // back on the floor, nothing is overhead
            robot.grip = false;
            run(3000);
            assert.notDeepEqual(world.rock, before, `${key} drills again without Q`);
        }
    }
});

test("Up or D leaps out of water onto a ledge", () => {
    for (const key of ["up", "jump"]) {
        const { world, robot, at, carve, run } = setup(8);
        carve(10, 3, 8);
        carve(11, 3, 5);
        for (let row = 6; row <= 8; row++) world.fluid[at(10, row)] = WATER;
        if (key === "up") press(robot, "up");
        else pressJump(robot);
        press(robot, "right");
        for (let time = 0; time < 3000 && robot.column === 10; time += 16) run(16);
        releaseJump(robot);
        robot.held = [];
        run(1000);
        assert.deepEqual([robot.column, robot.row], [11, 5], key);
    }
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

test("walls can't be gripped without the claws, and Q then doesn't stop the drill", () => {
    const { world, robot, at, carve, run } = setup(10);
    carve(10, 1, 10);
    robot.upgrades.claws = 0;
    robot.grip = true;
    press(robot, "up");
    run(3000);
    assert.equal(robot.row, 10);
    release(robot, "up");
    press(robot, "left");
    run(400);
    assert.equal(world.rock[at(9, 10)], EMPTY);
});

test("the jetpack flies once D is pressed again in the air, until its thrust runs out", () => {
    const highest = level => {
        const { robot, carve, run } = setup(30);
        carve(10, 5, 30);
        robot.upgrades.jetpack = level;
        run(32);
        pressJump(robot);
        run(200);
        releaseJump(robot);
        run(32);
        pressJump(robot);
        let top = robot.y;
        for (let time = 0; time < 3000; time += 16) {
            run(16);
            top = Math.min(top, robot.y);
        }
        assert.equal(robot.row, 30);
        assert.equal(robot.jetMs, 0, "run dry, landing does not recharge it");
        return 30.5 - top;
    };
    const [none, first, second] = [0, 1, 2].map(highest);
    assert.ok(none < 2.4 && first > none + 2 && second > first + 3, `${none} ${first} ${second}`);
});

test("the jetpack can break a fall", () => {
    const { robot, carve, run } = setup();
    carve(10, 1, 20);
    robot.upgrades.jetpack = 2;
    robot.jetMs = 1400;
    while (robot.row < 14) run(16);
    pressJump(robot);
    run(600);
    releaseJump(robot);
    run(3000);
    assert.equal(robot.row, 20);
    assert.equal(robot.hull, 100);
});

test("a full hold swaps its cheapest mineral for better, and never loses a gem", () => {
    const id = key => config.gems.findIndex(gem => gem.key === key) + 1;
    const size = config.upgrades.cargo[0];
    const dig = (hold, find) => {
        const { world, robot, at, run } = setup();
        robot.cargo = [...hold];
        world.gem[at(10, 1)] = id(find);
        press(robot, "down");
        run(200);
        return { broke: world.rock[at(10, 1)] === EMPTY, cargo: robot.cargo, left: world.gem[at(10, 1)] };
    };
    const coal = Array(size).fill(id("coal"));
    const quartz = Array(size).fill(id("quartz"));
    for (const find of ["quartz", "gold"]) {
        const { cargo } = dig(coal, find);
        assert.equal(cargo.length, size);
        assert.ok(cargo.includes(id(find)));
    }
    assert.deepEqual(dig(coal, "coal"), { broke: true, cargo: coal, left: 0 });
    assert.deepEqual(dig(quartz, "gold"), { broke: true, cargo: quartz, left: 0 });
    assert.deepEqual(dig(quartz, "ruby"), { broke: false, cargo: quartz, left: id("ruby") });
});

test("the grip runs out, and does not come back on landing", () => {
    const climbed = level => {
        const { robot, carve, run } = setup(20);
        carve(10, 1, 20);
        robot.upgrades.claws = level;
        robot.grip = true;
        press(robot, "up");
        do run(16); while (robot.gripMs > 0);
        const top = robot.y;
        release(robot, "up");
        robot.grip = false;
        place(robot, 10, 20);
        run(100);
        assert.equal(robot.gripMs, 0, "worn out, landing does not recharge it");
        return 20.5 - top;
    };
    const [first, third, last] = [1, 3, 5].map(climbed);
    assert.ok(first > 2 && first < 4.5 && third > first + 3 && last > third + 5, `${first} ${third} ${last}`);
});

test("run down to nothing, the jetpack and claws stay out of use until the base", () => {
    const robot = createRobot();
    Object.assign(robot.upgrades, { jetpack: 2, claws: 1 });
    Object.assign(robot, { jetSpent: true, gripSpent: true });
    const world = createWorld(1);
    place(robot, 5, 0);
    for (let n = 0; n < 20; n++) update(robot, world, 16);
    assert.deepEqual([robot.jetMs, robot.gripMs], [0, 0], "standing doesn't refill them");

    place(robot, config.baseFirstColumn, 0);
    for (let n = 0; n < 20; n++) update(robot, world, 16);
    assert.deepEqual([robot.jetSpent, robot.gripSpent], [false, false]);
    assert.deepEqual([robot.jetMs, robot.gripMs], [config.upgrades.jetpack[2], config.upgrades.claws[1]]);
});
