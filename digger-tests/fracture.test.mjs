import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, PLATEAU, ROCK, WATER, cellIndex, createWorld, dangerAt } from "../digger/world.js";
import { createRobot, place, placeCharge } from "../digger/robot.js";
import { createHazards, notice, updateHazards } from "../digger/hazards.js";
import { generateWorld } from "../digger/generate.js";

const { breaks, settled } = config.tremor;

// Soil, with the robot far off on the surface, and events handled as main.js does.
function setup() {
    const world = createWorld(1);
    const hazards = createHazards();
    const robot = createRobot();
    place(robot, 2, 0);
    const log = [];
    const at = (x, y) => cellIndex(world, x, y);
    const open = (x, y) => { world.rock[at(x, y)] = EMPTY; };
    const set = (x, y, key, stress = 0) => {
        world.rock[at(x, y)] = ROCK[key];
        world.crack[at(x, y)] = stress;
    };
    const tell = event => {
        notice(hazards, world, event, robot);
        log.push(event);
    };
    const run = ms => {
        for (let time = 0; time < ms; time += 16) {
            updateHazards(hazards, world, 16, robot);
            for (let i = 0; i < robot.events.length; i++) tell(robot.events[i]);
            robot.events.length = 0;
        }
    };
    const of = type => log.filter(event => event.type === type);
    const drillAt = (x, y, material = "soil") => tell({ type: "hit", index: at(x, y), material });
    return { world, hazards, robot, at, open, set, run, of, drillAt, tell };
}

// A cracked ceiling three wide and two thick at rows 9 and 10, over a gap four deep.
function ceiling(stress = 1) {
    const cave = setup();
    for (const x of [10, 11, 12]) {
        cave.set(x, 9, "basalt", stress);
        cave.set(x, 10, "sandstone", stress);
        for (let y = 11; y <= 14; y++) cave.open(x, y);
        cave.set(x, 15, "granite");
    }
    place(cave.robot, 8, 9);   // close enough to shake it, out of its way
    return cave;
}

test("tremors widen cracks until the slab gives way, falling in one piece", () => {
    const { world, at, run, drillAt, hazards } = ceiling();
    run(3000);
    assert.equal(world.rock[at(10, 10)], ROCK.sandstone, "it holds while nothing shakes it");
    for (let n = 1; n < breaks - 1; n++) drillAt(9, 9);
    assert.equal(world.crack[at(10, 9)], breaks - 1);
    assert.equal(hazards.shaking.length, 0);
    drillAt(9, 9);
    assert.equal(hazards.shaking.length, 6);
    run(3000);
    for (const x of [10, 11, 12]) {
        assert.equal(world.rock[at(x, 14)], ROCK.sandstone);
        assert.equal(world.rock[at(x, 13)], ROCK.basalt);
        assert.equal(world.rock[at(x, 9)], EMPTY);
        assert.equal(world.crack[at(x, 14)], settled);   // it lands out of reach of the robot
    }
});

test("a slab stays while most of it rests on something, and a plateau props it", () => {
    for (const hold of ["rock", "plateau"]) {
        const cave = ceiling(breaks - 1);
        const { world, at, run, drillAt } = cave;
        for (const x of [10, 11]) {
            if (hold === "rock") cave.set(x, 11, "soil");
            else world.built[at(x, 11)] = PLATEAU;
        }
        drillAt(9, 9);
        run(3000);
        assert.notEqual(world.rock[at(12, 10)], EMPTY, hold);
    }
});

test("a slab comes down where most of its support is gone, the rest staying", () => {
    const cave = ceiling(breaks - 1);
    cave.set(10, 11, "soil");
    cave.drillAt(9, 9);
    cave.run(3000);
    assert.equal(cave.world.rock[cave.at(10, 10)], ROCK.sandstone);
    assert.equal(cave.world.rock[cave.at(11, 14)], ROCK.sandstone);
});

test("a slab from high enough smashes through soft rock", () => {
    const cave = ceiling(breaks - 1);
    for (const x of [10, 11, 12]) {
        cave.set(x, 15, "soil");
        cave.open(x, 16);
    }
    cave.drillAt(9, 9);
    cave.run(4000);
    assert.equal(cave.world.rock[cave.at(11, 16)], ROCK.sandstone, "it went through the soil of row 15");
    assert.ok(cave.of("slam").length >= 1);
    assert.equal(cave.world.rock[cave.at(11, 17)], ROCK.soil, "and no further");
});

test("a slab on the robot hurts and buries it", () => {
    const { robot, run, drillAt, of } = ceiling(breaks - 1);
    place(robot, 11, 14);
    drillAt(9, 9);
    run(3000);
    assert.equal(robot.hull, 100 - config.slab.damage);
    assert.equal(of("buried").length, 1);
});

test("a charge shakes cracks far around", () => {
    const { world, robot, at, run, tell } = ceiling(breaks - 1);
    robot.items.charge = 1;
    place(robot, 15, 9);
    placeCharge(robot, world);
    tell(robot.events.pop());
    place(robot, 8, 9);
    run(4000);
    assert.equal(world.rock[at(10, 14)], ROCK.sandstone);
});

test("water soaks the earth beside it until it gives way", () => {
    const { world, robot, at, open, set, run } = setup();
    for (const x of [9, 11]) set(x, 20, "granite");
    set(10, 21, "clay");
    open(10, 20);
    open(10, 22);
    world.fluid[at(10, 20)] = WATER;
    world.revealed.fill(1);
    place(robot, 8, 21);
    run(200000);
    assert.equal(world.rock[at(10, 21)], EMPTY, "the clay floor has gone");
});

test("water seen against hot rock boils off and throws the robot", () => {
    const { world, robot, at, open, set, run, of } = setup();
    for (const x of [10, 11]) open(x, 30);
    set(9, 30, "hot");
    world.fluid[at(10, 30)] = WATER;
    place(robot, 11, 30);
    run(1500);
    assert.equal(world.fluid[at(10, 30)], WATER, "not before it is seen");
    world.revealed.fill(1);
    run(1000);
    assert.equal(world.fluid[at(10, 30)], 0);
    assert.equal(of("steam").length, 1);
    assert.equal(robot.hull, 100 - config.steam.damage);
    assert.ok(robot.vy < 0 && robot.vx > 0);
});

test("a boulder falls, rolls on, and drops off the next edge", () => {
    const { world, at, open, set, run, tell } = setup();
    for (let x = 10; x <= 18; x++) open(x, 41);
    for (let y = 38; y <= 40; y++) open(10, y);
    open(14, 42);
    set(10, 38, "boulder");
    tell({ type: "broke", index: at(11, 38), material: "soil", blast: true });
    run(4000);
    const found = world.rock.findIndex(rock => rock === ROCK.boulder);
    assert.equal(found, at(14, 42));
});

test("a boulder rolling into the robot hurts it", () => {
    const { robot, at, open, set, run, tell } = setup();
    for (let x = 10; x <= 14; x++) open(x, 41);
    for (let y = 38; y <= 40; y++) open(10, y);
    set(10, 38, "boulder");
    place(robot, 12, 41);
    tell({ type: "broke", index: at(11, 38), material: "soil", blast: true });
    run(4000);
    assert.equal(robot.hull, 100 - Math.round(config.boulder.damage * dangerAt(41)));
});

test("maps hold fractures and boulders, away from the base", () => {
    for (let seed = 0; seed < 5; seed++) {
        const world = generateWorld(seed);
        assert.ok(world.crack.filter(value => value).length > 300);
        assert.ok(world.rock.filter(rock => rock === ROCK.boulder).length > 20);
        world.crack.forEach((value, index) => {
            if (value) assert.ok(world.rock[index] !== EMPTY && world.rock[index] !== ROCK.obsidian);
        });
        for (let row = 1; row <= 5; row++) assert.equal(world.crack[cellIndex(world, 32, row)], 0);
    }
});

test("nothing shakes further than a few cells from the robot", () => {
    const { world, robot, at, run, drillAt, hazards } = ceiling(breaks - 1);
    place(robot, 2, 9);
    drillAt(9, 9);
    run(3000);
    assert.equal(hazards.trembling.size, 0);
    assert.equal(world.crack[at(10, 9)], breaks - 1);
    assert.equal(world.rock[at(10, 10)], ROCK.sandstone);
});

test("a rolling boulder is slower than the robot, so it can be outrun", () => {
    assert.ok(config.boulder.rollMs > config.upgrades.motors[0]);
});
