import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, FLOOR, OIL, ROCK, SAND, WATER, breakCell, cellIndex, createWorld, materialAt } from "../digger/world.js";
import { createRobot, place, placeCharge, press, update } from "../digger/robot.js";
import { createHazards, notice, updateHazards } from "../digger/hazards.js";

const { shakeMs, fallMs, triggerDepth } = config.rubble;
const { fuseMs } = config.items.charge;
const delay = config.chainDelayMs;

// A world of soil, the robot far off on the surface. Events are handled as main.js does.
function setup() {
    const world = createWorld(1);
    const hazards = createHazards();
    const robot = createRobot();
    place(robot, 2, 0);
    const log = [];
    const at = (x, y) => cellIndex(world, x, y);
    const put = (x, y, key) => { world.rock[at(x, y)] = key ? ROCK[key] : EMPTY; };
    const clear = (x, ...rows) => rows.forEach(y => put(x, y));
    const stand = (column, row) => place(robot, column, row);
    const drain = () => {
        for (let i = 0; i < robot.events.length; i++) {
            notice(hazards, world, robot.events[i], robot);
            log.push(robot.events[i]);
        }
        robot.events.length = 0;
    };
    const run = ms => {
        updateHazards(hazards, world, ms, robot);
        drain();
    };
    // What robot.js does when the drill breaks a cell.
    const drill = (x, y) => {
        const index = at(x, y);
        const material = materialAt(world, index);
        breakCell(world, index);
        robot.events.push({ type: "broke", index, material }, { type: "opened", index });
        drain();
    };
    const charge = (x, y) => {
        const { column, row } = robot;
        stand(x, y);
        robot.items.charge = 1;
        placeCharge(robot, world);
        stand(column, row);
        drain();
    };
    const of = type => log.filter(event => event.type === type);
    const isRock = (x, y, key) => world.rock[at(x, y)] === (key ? ROCK[key] : EMPTY);
    return { world, hazards, robot, log, at, put, clear, stand, drain, run, drill, charge, of, isRock };
}

// Rubble at (10, 10) over a shaft three cells deep.
function ceiling() {
    const cave = setup();
    cave.put(10, 10, "rubble");
    cave.clear(10, 11, 12, 13);
    return cave;
}

test("hanging rubble waits for something to happen", () => {
    const { hazards, robot, at, drain, run, isRock } = ceiling();
    run(5000);
    robot.events.push({ type: "opened", index: at(10, 11) }, { type: "hit", index: at(11, 10), material: "soil" });
    drain();
    run(5000);
    assert.deepEqual(hazards.shaking, []);
    assert.ok(isRock(10, 10, "rubble"));
});

test("a broken neighbour, diagonals counting, shakes it; further away doesn't", () => {
    for (const [x, y] of [[9, 9], [11, 10], [11, 11], [10, 9]]) {
        const cave = ceiling();
        cave.drill(x, y);
        assert.deepEqual(cave.hazards.shaking.map(({ index, left }) => [index, left]), [[cave.at(10, 10), shakeMs]], `${x},${y}`);
    }
    const cave = ceiling();
    cave.drill(12, 10);
    cave.drill(10, 8);
    assert.deepEqual(cave.hazards.shaking, []);
});

test("supported rubble doesn't shake", () => {
    const cave = setup();
    cave.put(10, 10, "rubble");
    cave.drill(11, 10);
    assert.deepEqual(cave.hazards.shaking, []);
    cave.drill(10, 11);   // its support, and a neighbour
    assert.equal(cave.hazards.shaking.length, 1);
});

test("it shakes, then falls a cell at a time and comes to rest", () => {
    const { hazards, at, drill, run, of, isRock } = ceiling();
    drill(11, 10);
    run(shakeMs - 1);
    assert.equal(hazards.shaking.length, 1);
    assert.equal(hazards.falling.length, 0);

    run(1);
    assert.deepEqual(hazards.shaking, []);
    assert.deepEqual(hazards.falling.map(({ index, elapsed }) => [index, elapsed]), [[at(10, 10), 0]]);
    run(fallMs - 1);
    assert.ok(isRock(10, 10, "rubble"));
    run(1);
    assert.ok(isRock(10, 10));
    assert.ok(isRock(10, 11, "rubble"));
    assert.deepEqual(hazards.falling.map(({ index, elapsed }) => [index, elapsed]), [[at(10, 11), 0]]);
    assert.equal(of("opened").at(-1).index, at(10, 10));

    run(2 * fallMs);
    assert.ok(isRock(10, 13, "rubble"));
    assert.deepEqual(hazards.falling, []);
});

test("one long frame does the same as many short ones", () => {
    const { hazards, drill, run, isRock } = ceiling();
    drill(11, 10);
    run(shakeMs + 3 * fallMs);
    assert.ok(isRock(10, 13, "rubble"));
    assert.deepEqual(hazards.falling, []);
});

test("the robot just below, with nothing solid between, shakes it", () => {
    const shaft = () => {
        const cave = setup();
        cave.put(10, 10, "rubble");
        for (let row = 11; row <= 16; row++) cave.put(10, row);
        return cave;
    };

    const near = shaft();
    near.stand(10, 10 + triggerDepth);
    near.run(1);
    assert.equal(near.hazards.shaking.length, 1);

    const far = shaft();
    far.stand(10, 11 + triggerDepth);
    far.run(1);
    assert.deepEqual(far.hazards.shaking, []);

    const beside = shaft();
    beside.stand(11, 12);
    beside.run(1);
    assert.deepEqual(beside.hazards.shaking, []);

    const covered = shaft();
    covered.put(10, 12, "soil");
    covered.stand(10, 13);
    covered.run(1);
    assert.deepEqual(covered.hazards.shaking, []);
});

test("rubble landing on the robot hurts and shatters", () => {
    const { hazards, robot, at, stand, run, of, isRock } = ceiling();
    stand(10, 13);
    run(shakeMs + 2 * fallMs);
    assert.equal(robot.hull, 100);
    assert.ok(isRock(10, 12, "rubble"));

    run(fallMs);
    assert.equal(robot.hull, 100 - config.rubble.damage);
    assert.deepEqual(of("hurt").map(event => event.cause), ["rubble"]);
    assert.deepEqual(of("broke").map(event => [event.index, event.material]), [[at(10, 12), "rubble"]]);
    assert.ok(isRock(10, 12));
    assert.ok(isRock(10, 13));
    assert.deepEqual(hazards.falling, []);
});

test("a robot half under the rubble is hit as well", () => {
    const { robot, drill, stand, run, isRock } = ceiling();
    stand(11, 11);
    robot.x = 11.2;
    drill(11, 10);
    run(shakeMs + fallMs);
    assert.equal(robot.hull, 100 - config.rubble.damage);
    assert.ok(isRock(10, 10));
    assert.ok(isRock(10, 11));
});

test("it sinks through water, which rises, and rests on sand", () => {
    const { world, hazards, at, put, drill, run, isRock } = ceiling();
    put(10, 13);
    world.fluid[at(10, 11)] = WATER;
    world.fluid[at(10, 12)] = WATER;
    world.fluid[at(10, 13)] = SAND;
    drill(11, 10);
    run(shakeMs + 5 * fallMs);
    assert.ok(isRock(10, 12, "rubble"));
    assert.deepEqual([10, 11, 12, 13].map(y => world.fluid[at(10, y)]), [WATER, WATER, 0, SAND]);
    assert.deepEqual(hazards.falling, []);
});

test("drilling rubble that is shaking stops it", () => {
    const { hazards, drill, run } = ceiling();
    drill(11, 10);
    run(100);
    drill(10, 10);
    run(shakeMs);
    assert.deepEqual(hazards.shaking, []);
    assert.deepEqual(hazards.falling, []);
});

test("rubble that falls behind another doesn't stop in mid-air", () => {
    for (const gap of [0, 10, fallMs - 1]) {
        const { world, hazards, at, put, run, isRock } = setup();
        for (let row = 11; row <= 16; row++) put(10, row);
        put(10, 9, "rubble");
        put(10, 10, "rubble");
        hazards.falling.push({ index: at(10, 9), elapsed: gap, group: {} }, { index: at(10, 10), elapsed: 0, group: {} });
        for (let i = 0; i < 100; i++) run(10);
        assert.ok(isRock(10, 16, "rubble"), `gap ${gap}`);
        assert.ok(isRock(10, 15, "rubble"), `gap ${gap}`);
        assert.equal(world.rock.filter(rock => rock === ROCK.rubble).length, 2);
        assert.deepEqual(hazards.falling, []);
    }
});

test("rubble holding a gem stays up, so the gem isn't lost", () => {
    const { world, hazards, at, drill, run } = ceiling();
    world.gem[at(10, 10)] = 1;
    drill(11, 10);
    run(5000);
    assert.deepEqual(hazards.shaking, []);
    assert.equal(world.gem[at(10, 10)], 1);
});

// Gas shale at (10, 20), surrounded by soil except where a test says otherwise.
function seam() {
    const cave = setup();
    cave.put(10, 20, "gas");
    return cave;
}

test("drilled gas shale breaks soft neighbours only, once", () => {
    const { world, at, put, drill, run, of, isRock } = seam();
    put(9, 19, "granite");
    put(10, 19, "sandstone");
    put(11, 19, "clay");
    put(9, 20);
    world.fluid[at(9, 20)] = SAND;
    put(11, 20, "rubble");
    put(9, 21, "ice");
    world.gem[at(10, 21)] = 3;

    drill(10, 20);
    run(16);
    run(5000);

    assert.equal(of("exploded").length, 1);
    const [boom] = of("exploded");
    assert.equal(boom.index, at(10, 20));
    assert.equal(boom.cause, "gas");
    assert.equal(boom.cells.length, 9);
    assert.ok(isRock(9, 19, "granite"));
    assert.ok(isRock(10, 19, "sandstone"));
    for (const [x, y] of [[11, 19], [9, 20], [11, 20], [9, 21], [11, 21]]) assert.ok(isRock(x, y), `${x},${y}`);
    assert.equal(world.fluid[at(9, 20)], 0);
    assert.ok(isRock(10, 21, "soil"));
    assert.equal(world.gem[at(10, 21)], 3);
    assert.ok(isRock(12, 20, "soil"));   // out of range
    assert.deepEqual(of("broke").map(event => event.material).sort(),
        ["clay", "gas", "ice", "rubble", "sand", "soil"]);
});

test("a gas blast hurts within 1 cell, diagonals counting", () => {
    for (const [column, row, hurt] of [[11, 19, true], [9, 20, true], [12, 20, false], [10, 18, false]]) {
        const { robot, put, stand, drill, run } = seam();
        put(column, row);
        stand(column, row);
        drill(10, 20);
        run(16);
        assert.equal(robot.hull, hurt ? 100 - config.blastDamage.gas : 100, `${column},${row}`);
    }
});

test("touching shale goes off one delay after another, each once", () => {
    const { world, hazards, at, put, drill, run, of, isRock } = seam();
    put(11, 21, "gas");   // diagonal to the first
    put(12, 21, "gas");
    put(12, 22, "gas");

    drill(10, 20);
    run(0);
    assert.equal(of("exploded").length, 1);
    assert.deepEqual(hazards.pending, [{ index: at(11, 21), left: delay }]);
    assert.ok(isRock(11, 21, "gas"));

    run(delay - 1);
    assert.equal(of("exploded").length, 1);
    run(1);
    assert.equal(of("exploded").length, 2);
    assert.deepEqual(hazards.pending.map(shale => shale.index).sort(), [at(12, 21), at(12, 22)].sort());

    run(delay);
    run(5000);
    assert.deepEqual(of("exploded").map(event => event.index).sort(),
        [at(10, 20), at(11, 21), at(12, 21), at(12, 22)].sort());
    assert.deepEqual(hazards.pending, []);
    assert.ok(!world.rock.includes(ROCK.gas));
});

test("drilling shale already set off makes it go off at once, and once", () => {
    const { hazards, at, put, drill, run, of } = seam();
    put(11, 20, "gas");
    drill(10, 20);
    run(100);
    drill(11, 20);
    run(1);
    assert.equal(of("exploded").length, 2);
    assert.equal(of("exploded")[1].index, at(11, 20));
    run(5000);
    assert.equal(of("exploded").length, 2);
    assert.deepEqual(hazards.pending, []);
});

test("a blast never sets off shale holding a gem", () => {
    const { world, at, put, drill, run, of, isRock } = seam();
    put(11, 20, "gas");
    world.gem[at(11, 20)] = 4;
    drill(10, 20);
    run(5000);
    assert.equal(of("exploded").length, 1);
    assert.ok(isRock(11, 20, "gas"));
    assert.equal(world.gem[at(11, 20)], 4);
});

test("a charge goes off after its fuse and spares obsidian and gems", () => {
    const { world, hazards, robot, at, put, charge, run, of, isRock } = setup();
    put(10, 20);
    put(9, 19, "obsidian");
    put(10, 19, "granite");
    put(11, 19, "basalt");
    put(9, 20, "hot");
    put(11, 20);
    world.fluid[at(11, 20)] = SAND;
    world.gem[at(10, 21)] = 5;
    put(11, 21, "rubble");

    charge(10, 20);
    assert.deepEqual(hazards.charges, [{ index: at(10, 20), left: fuseMs }]);
    run(fuseMs - 1);
    assert.equal(of("exploded").length, 0);
    assert.ok(isRock(10, 19, "granite"));

    run(1);
    assert.equal(of("exploded")[0].cause, "charge");
    assert.deepEqual(hazards.charges, []);
    for (const [x, y] of [[10, 19], [11, 19], [9, 20], [11, 20], [9, 21], [11, 21]]) assert.ok(isRock(x, y), `${x},${y}`);
    assert.equal(world.fluid[at(11, 20)], 0);
    assert.ok(isRock(9, 19, "obsidian"));
    assert.ok(isRock(10, 21, "soil"));
    assert.equal(world.gem[at(10, 21)], 5);
    assert.ok(isRock(12, 20, "soil"));
    assert.equal(robot.hull, 100);
});

test("a charge hurts whoever stayed within 1 cell", () => {
    const { robot, put, stand, charge, run, of } = setup();
    put(10, 20);
    put(11, 21);
    stand(11, 21);
    charge(10, 20);
    run(fuseMs);
    assert.equal(robot.hull, 100 - config.blastDamage.charge);
    assert.deepEqual(of("hurt").map(event => event.cause), ["charge"]);
});

test("a charge sets off shale in range after the chain delay", () => {
    const { at, put, charge, run, of, isRock } = seam();
    put(9, 20);
    charge(9, 20);
    run(fuseMs);
    assert.equal(of("exploded").length, 1);
    assert.ok(isRock(10, 20, "gas"));
    run(delay - 1);
    assert.equal(of("exploded").length, 1);
    run(1);
    assert.deepEqual(of("exploded").map(event => [event.index, event.cause]),
        [[at(9, 20), "charge"], [at(10, 20), "gas"]]);
    assert.ok(isRock(10, 20));
});

test("the floor survives, and the map's edge doesn't wrap", () => {
    const { world, put, charge, run, of, isRock } = setup();
    const bottom = config.rows - 2;
    put(0, bottom);
    charge(0, bottom);
    run(fuseMs);
    assert.equal(of("exploded")[0].cells.length, 6);
    assert.equal(world.rock[cellIndex(world, 0, bottom + 1)], FLOOR);
    assert.ok(isRock(1, bottom));
    assert.ok(isRock(config.columns - 1, bottom - 1, "soil"));
});

test("a blast that breaks shaking rubble leaves nothing to fall", () => {
    const cave = ceiling();
    cave.put(12, 10);
    cave.charge(11, 10);
    cave.drill(9, 10);
    assert.equal(cave.hazards.shaking.length, 1);
    cave.hazards.shaking[0].left = fuseMs + 100;
    cave.run(fuseMs);
    assert.ok(cave.isRock(10, 10));
    assert.deepEqual(cave.hazards.shaking, []);
});

test("rubble resting on rubble comes loose when the lower one falls away", () => {
    const { world, at, put, clear, drill, run } = setup();
    put(10, 5, "rubble");
    put(10, 6, "rubble");
    clear(10, 8, 9);
    drill(10, 7);
    run(shakeMs);
    run(10000);
    assert.equal(world.rock[at(10, 9)], ROCK.rubble);
    assert.equal(world.rock[at(10, 8)], ROCK.rubble);
    assert.equal(world.rock[at(10, 6)], EMPTY);
});

test("loose earth caves in once undermined, and buries the robot until it gets out", () => {
    const world = createWorld(1);
    const at = (column, row) => row * world.columns + column;
    for (const row of [10, 11, 12]) world.rock[at(10, row)] = 0;
    world.rock[at(10, 9)] = ROCK.loose;
    const robot = createRobot();
    place(robot, 10, 12);
    const hazards = createHazards();
    let buried = false;
    for (let time = 0; time < 1500 && !buried; time += 16) {
        update(robot, world, 16);
        updateHazards(hazards, world, 16, robot);
        buried = robot.events.some(event => event.type === "buried");
    }
    assert.ok(buried);
    assert.equal(robot.hull, 100 - config.loose.damage);
    press(robot, "left");
    const { x } = robot;
    update(robot, world, 100);
    assert.equal(robot.x, x, "stuck");
    for (let n = 0; n < 6; n++) press(robot, "left");
    update(robot, world, 100);
    assert.ok(robot.x < x, "out");
});

test("cracked earth comes down and buries too, and poured clay is soft to a blast", () => {
    const world = createWorld(1);
    const at = (column, row) => row * world.columns + column;
    for (const row of [10, 11, 12]) world.rock[at(10, row)] = 0;
    world.rock[at(10, 9)] = ROCK.crumbly;
    const robot = createRobot();
    place(robot, 10, 12);
    const hazards = createHazards();
    let buried = false;
    for (let time = 0; time < 2000 && !buried; time += 16) {
        update(robot, world, 16);
        updateHazards(hazards, world, 16, robot);
        buried = robot.events.some(event => event.type === "buried");
    }
    assert.ok(buried);
    assert.equal(robot.hull, 100 - config.crumbly.damage);

    world.rock[at(20, 20)] = 0;
    world.fluid[at(20, 20)] = 3;
    assert.equal(materialAt(world, at(20, 20)), "clay");
    robot.events.length = 0;
    hazards.pending.push({ index: at(21, 20), left: 0 });
    updateHazards(hazards, world, 16, robot);
    assert.equal(world.fluid[at(20, 20)], 0);
});

test("petroleum that meets hot rock goes up, and takes the rest of the pool with it", () => {
    const { world, robot, at, put, run, of } = setup();
    for (let x = 10; x <= 20; x++) {
        put(x, 30);
        world.fluid[at(x, 30)] = OIL;
    }
    put(9, 30, "hot");
    world.revealed.fill(1);
    for (let n = 0; n < 400; n++) run(16);
    assert.ok(world.fluid.every(fluid => fluid !== OIL));
    assert.ok(of("exploded").length >= 3);
    assert.ok(of("exploded").every(event => event.cause === "oil"));
    assert.equal(robot.hull, 100, "it was well away");
});
