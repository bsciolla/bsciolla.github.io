import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { createRng } from "../digger/rng.js";
import { EMPTY, OIL, SAND, SLUMP, WATER, cellIndex, createWorld } from "../digger/world.js";
import { createFluids, stepFluids, updateFluids, wake, wakeAll } from "../digger/fluids.js";

// A drawing carved into solid soil: "#" rock, "." empty, "s" sand, "w" water, "o" petroleum.
function carve(lines) {
    const world = createWorld(1);
    const at = (x, y) => cellIndex(world, 10 + x, 10 + y);
    lines.forEach((line, y) => [...line].forEach((letter, x) => {
        if (letter === "#") return;
        world.rock[at(x, y)] = EMPTY;
        world.fluid[at(x, y)] = { ".": 0, s: SAND, w: WATER, c: SLUMP, o: OIL }[letter];
    }));
    const picture = () => lines.map((line, y) => [...line].map((_, x) => {
        return world.rock[at(x, y)] === EMPTY ? ".swco"[world.fluid[at(x, y)]] : "#";
    }).join(""));
    const fluids = createFluids();
    wakeAll(fluids, world);
    return { world, fluids, at, picture };
}

// Steps until nothing is active.
function settle({ world, fluids }, occupied = []) {
    for (let i = 0; i < 1000; i++) {
        if (!fluids.active.size) return;
        stepFluids(fluids, world, occupied);
    }
    assert.fail("still moving after 1000 steps");
}

test("clay piles up as steeply as it can", () => {
    const pit = carve([
        "..c..",
        "..c..",
        "..c..",
        "..c..",
        "....."
    ]);
    settle(pit);
    assert.deepEqual(pit.picture(), [
        ".....",
        ".....",
        ".....",
        "..c..",
        ".ccc."
    ]);
});

test("sand falls and spreads out", () => {
    const pit = carve([
        "..s..",
        "..s..",
        "..s..",
        "..s..",
        "....."
    ]);
    settle(pit);
    assert.deepEqual(pit.picture(), [
        ".....",
        ".....",
        ".....",
        ".....",
        ".ssss"
    ]);
});

test("a step runs every fluidStepMs", () => {
    const { world, fluids, at } = carve(["s", ".", "."]);
    updateFluids(fluids, world, config.fluidStepMs - 1, []);
    assert.equal(world.fluid[at(0, 0)], SAND);
    updateFluids(fluids, world, 1, []);
    assert.equal(world.fluid[at(0, 1)], SAND);
    updateFluids(fluids, world, config.fluidStepMs, []);
    assert.equal(world.fluid[at(0, 2)], SAND);
});

test("sand rests on the robot until it leaves", () => {
    const shaft = carve(["s", ".", "."]);
    const { world, fluids, at } = shaft;
    settle(shaft, [at(0, 2)]);
    assert.deepEqual(shaft.picture(), [".", "s", "."]);

    wake(fluids, world, at(0, 2));
    settle(shaft);
    assert.deepEqual(shaft.picture(), [".", ".", "s"]);
});

test("sand doesn't take the robot's cell for a drop, and step to and fro over its head", () => {
    const ledge = carve([
        "#s...#",
        "#.##.#",
        "######"
    ]);
    settle(ledge, [ledge.at(1, 1)]);
    assert.deepEqual(ledge.picture(), [
        "#....#",
        "#.##s#",
        "######"
    ]);
});

test("sand sinks in water", () => {
    const shaft = carve(["s", "s", "w", "w"]);
    settle(shaft);
    assert.deepEqual(shaft.picture(), ["w", "w", "s", "s"]);
});

test("water goes into the robot's cell", () => {
    const shaft = carve(["w", "."]);
    settle(shaft, [shaft.at(0, 1)]);
    assert.deepEqual(shaft.picture(), [".", "w"]);
});

test("water drains down a hole", () => {
    const floor = carve([
        "ww.....",
        "###.###",
        "###.###",
        "###.###"
    ]);
    settle(floor);
    assert.deepEqual(floor.picture(), [
        ".......",
        "###.###",
        "###w###",
        "###w###"
    ]);
});

test("water with no drop in reach stays put", () => {
    const level = "w" + ".".repeat(config.waterDropReach);
    const wall = "#".repeat(config.waterDropReach);

    const flat = carve(["w.ww..w", "#######"]);
    stepFluids(flat.fluids, flat.world, []);
    assert.equal(flat.fluids.active.size, 0);
    assert.deepEqual(flat.picture(), ["w.ww..w", "#######"]);

    const tooFar = carve([level + ".", wall + "#."]);
    settle(tooFar);
    assert.equal(tooFar.world.fluid[tooFar.at(0, 0)], WATER);

    const inReach = carve([level, wall + "."]);
    settle(inReach);
    assert.equal(inReach.world.fluid[inReach.at(config.waterDropReach, 1)], WATER);
});

test("a closed pocket holds until the rock under it goes", () => {
    const lines = [
        "ss#ww",
        "ss#ww",
        "##.##",
        "##.##"
    ];
    const pockets = carve(lines);
    const { world, fluids, at } = pockets;
    settle(pockets);
    assert.deepEqual(pockets.picture(), lines);

    world.rock[at(1, 2)] = EMPTY;
    wake(fluids, world, at(1, 2));
    settle(pockets);
    assert.equal(world.fluid[at(2, 3)], SAND);
    assert.equal(world.fluid[at(3, 1)], WATER);

    world.rock[at(3, 2)] = EMPTY;
    wake(fluids, world, at(3, 2));
    settle(pockets);
    assert.equal(world.fluid[at(3, 2)], WATER);
});

test("a messy map settles, keeping every grain and drop and sparing the robot", () => {
    const world = createWorld(1);
    const random = createRng(5);
    for (let index = world.columns; index < world.columns * 60; index++) {
        if (random() < 0.3) continue;
        world.rock[index] = EMPTY;
        const draw = random();
        if (draw < 0.25) world.fluid[index] = SAND;
        else if (draw < 0.5) world.fluid[index] = WATER;
    }
    const occupied = [];
    for (let index = world.columns * 30; occupied.length < 20; index++) {
        if (world.rock[index] === EMPTY && !world.fluid[index]) occupied.push(index);
    }
    const count = kind => world.fluid.reduce((total, fluid) => total + (fluid === kind), 0);
    const sand = count(SAND);
    const water = count(WATER);

    const fluids = createFluids();
    wakeAll(fluids, world);
    for (let i = 0; i < 1000 && fluids.active.size; i++) {
        stepFluids(fluids, world, occupied);
        assert.equal(count(SAND), sand);
        assert.equal(count(WATER), water);
        assert.ok(occupied.every(index => world.fluid[index] !== SAND));
        assert.ok(world.fluid.every((fluid, index) => !fluid || world.rock[index] === EMPTY));
    }
    assert.equal(fluids.active.size, 0);

    // Nothing that could still move was left asleep.
    const rest = world.fluid.slice();
    wakeAll(fluids, world);
    stepFluids(fluids, world, occupied);
    wakeAll(fluids, world);
    stepFluids(fluids, world, occupied);
    assert.deepEqual(world.fluid, rest);
});

test("water under water is pushed along until the pool is level", () => {
    const pool = carve([
        "w.....",
        "w.....",
        "w....."
    ]);
    settle(pool);
    const [top, middle, bottom] = pool.picture();
    assert.equal(top, "......");
    assert.equal(middle, "......");
    assert.equal(bottom.split("w").length - 1, 3);
    const wide = carve(["ww..", "ww..", "####"]);
    settle(wide);
    assert.deepEqual(wide.picture(), ["....", "wwww", "####"]);
});

test("petroleum runs like water, and floats on it", () => {
    const tank = carve([
        "#w#",
        "#w#",
        "#o#",
        "#.#",
        "###"
    ]);
    settle(tank);
    assert.deepEqual(tank.picture(), ["###".replace("###", "#.#"), "#o#", "#w#", "#w#", "###"]);
});
