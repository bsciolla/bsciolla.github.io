import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, ROCK, SAND, cellIndex, createWorld, dangerAt } from "../digger/world.js";
import { createRobot, place, update } from "../digger/robot.js";
import { createHazards, updateHazards } from "../digger/hazards.js";
import { addCritter, createCritters, mayEnter, updateCritters } from "../digger/critters.js";

const kind = key => config.critters.kinds.find(entry => entry.key === key);

function setup(row) {
    const world = createWorld(3);
    const robot = createRobot();
    const critters = createCritters();
    const hazards = createHazards();
    place(robot, 30, row);
    robot.standing = true;
    robot.atBase = false;
    const at = (column, r) => cellIndex(world, column, r);
    const run = ms => {
        for (let time = 0; time < ms; time += 16) {
            update(robot, world, 16);
            updateCritters(critters, world, 16, robot, hazards);
            updateHazards(hazards, world, 16, robot);
        }
    };
    return { world, robot, critters, hazards, at, run };
}

test("animals turn up in the rock near the robot, of the kinds that live at its depth, and dig", () => {
    for (const [row, deep] of [[130, false], [400, true]]) {
        const { world, robot, critters, at, run } = setup(row);
        world.rock[at(30, row)] = EMPTY;
        const before = world.rock.filter(rock => rock === EMPTY).length;
        const seen = new Set();
        for (let n = 0; n < 40; n++) {
            run(1000);
            critters.list.forEach(critter => seen.add(critter.kind));
            robot.hull = 100;
            place(robot, 30, row);
            critters.met.clear();   // as if each were a new stretch of depth
        }
        assert.ok(seen.size > 1);
        assert.ok([...seen].every(({ damage }) => damage > 0 === deep), [...seen].map(entry => entry.key).join());
        assert.ok(critters.list.length <= config.critters.most);
        assert.ok(world.rock.filter(rock => rock === EMPTY).length > before + 20, "tunnels");
    }
});

test("a surface animal shoves the robot and goes on, without harm; a deep one hurts", () => {
    for (const [key, row, lost] of [["mole", 40, 0], ["gnawer", 300, kind("gnawer").damage]]) {
        const { robot, critters, at, world, run } = setup(row);
        for (let column = 20; column <= 40; column++) world.rock[at(column, row)] = EMPTY;
        world.random = () => 0.5;   // straight on
        const critter = addCritter(critters, key, 28, row, [1, 0]);
        run(1500);
        assert.equal(robot.hull, 100 - Math.round(lost * dangerAt(row)), key);
        assert.ok(robot.x > 30.8, `shoved to ${robot.x}`);
        assert.ok(!critter.gone);
    }
});

test("animals leave the base, gems, obsidian and the lifts alone, and the harmless ones pockets", () => {
    const { world, at } = setup(40);
    const worm = kind("worm");
    assert.ok(mayEnter(world, worm, 10, 40));
    world.gem[at(10, 40)] = 1;
    world.rock[at(11, 40)] = ROCK.obsidian;
    world.rock[at(13, 40)] = EMPTY;
    world.fluid[at(13, 40)] = SAND;
    for (const column of [10, 11, 12, 13]) assert.equal(mayEnter(world, worm, column, 40), false, String(column));
    assert.ok(mayEnter(world, kind("rockworm"), 12, 40), "a deep one digs beside a pocket");
    assert.equal(mayEnter(world, worm, config.baseFirstColumn, config.lifts[0]), false);
    assert.equal(mayEnter(world, worm, 20, 2), false);
});

test("a deep animal brings the roof down behind it", () => {
    const row = 300;
    const { world, critters, at, run } = setup(row - 20);
    world.rock[at(30, row - 20)] = EMPTY;
    world.random = () => 0.5;
    for (let column = 2; column <= 60; column++) world.rock[at(column, row)] = EMPTY;
    addCritter(critters, "borer", 10, row, [1, 0]);
    const rockAbove = () => [...Array(58).keys()].filter(column => world.rock[at(column + 2, row)] !== EMPTY).length;
    run(6000);
    assert.ok(rockAbove() > 0, "rubble in the gallery");
});

test("one animal at most for three screens of depth", () => {
    const { world, robot, critters, at, run } = setup(130);
    world.rock[at(30, 130)] = EMPTY;
    const seen = new Set();
    for (let n = 0; n < 60; n++) {
        run(1000);
        critters.list.forEach(critter => seen.add(critter));
        place(robot, 30, 130);
    }
    assert.equal(seen.size, 1);
});
