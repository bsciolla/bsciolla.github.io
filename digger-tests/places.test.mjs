import test from "node:test";
import assert from "node:assert/strict";

import { config } from "../digger/config.js";
import { generateWorld, settle } from "../digger/generate.js";
import { EMPTY, LADDER, ROCK, cellIndex, createWorld } from "../digger/world.js";
import { LAYOUTS, layPlaces, planOf, stamp } from "../digger/layouts.js";
import { FORMATIONS } from "../digger/formations.js";
import { STRUCTURES } from "../digger/structures.js";
import { createRng } from "../digger/rng.js";
import { loadGame, saveGame } from "../digger/save.js";
import { createRobot } from "../digger/robot.js";

const drawn = [...FORMATIONS, ...STRUCTURES];
const emptyResult = () => ({ cells: [], finds: [], folk: [], slump: [], gems: config.gems.map(() => 0) });

// Every plan a layout can be: the hand-drawn one, or many drawings at several depths.
function plans(layout) {
    if (layout.plan) return [layout.plan];
    return Array.from({ length: 120 }, (_, seed) => planOf(layout, createRng(seed), [60, 120, 210, 330, 520][seed % 5]));
}

test("there are over twice the kinds of place there were", () => {
    assert.ok(LAYOUTS.length >= 50, `${LAYOUTS.length}`);
    assert.ok(FORMATIONS.length >= 12 && STRUCTURES.length >= 6);
    assert.equal(new Set(LAYOUTS.map(layout => layout.name)).size, LAYOUTS.length, "each has its own name");
});

test("every drawing is a rectangle of known marks that fits the map", () => {
    for (const layout of drawn) {
        for (const plan of plans(layout)) {
            assert.ok(plan.every(line => line.length === plan[0].length), layout.key);
            assert.ok(plan.every(line => /^[-#.$*@BRLCFGHIOSWMPXTKQYAENJU=|]+$/.test(line)), layout.key);
            assert.ok(plan[0].length <= config.columns - 2 && plan.length <= 20, layout.key);
            plan.forEach((line, y) => [...line].forEach((mark, x) => {
                if (mark === "*" || mark === "@") assert.ok(!"-.*@SWMP|".includes(plan[y + 1][x]), `${layout.key} ${x},${y}`);
            }));
        }
    }
});

test("no drawing's water, sand or petroleum moves until something is dug", () => {
    for (const layout of drawn) {
        plans(layout).forEach((plan, seed) => {
            const world = createWorld(1);
            world.rock.fill(ROCK.soil);
            stamp(world, layout, 1, 100, false, emptyResult(), plan);
            const before = world.fluid.slice();
            settle(world);
            assert.deepEqual(world.fluid, before, `${layout.key}, drawing ${seed}`);
        });
    }
});

test("ladders drawn are there to climb, and gems in plain rock stay", () => {
    const world = createWorld(1);
    const at = (x, y) => cellIndex(world, x, y);
    world.gem[at(5, 100)] = world.gem[at(6, 100)] = world.gem[at(7, 100)] = 6;
    stamp(world, { key: "test", plan: ["#.B|"] }, 5, 100, false, emptyResult());
    assert.deepEqual([world.gem[at(5, 100)], world.gem[at(6, 100)], world.gem[at(7, 100)]], [6, 0, 0]);
    assert.deepEqual([world.rock[at(8, 100)], world.built[at(8, 100)]], [EMPTY, LADDER]);
});

test("a map gets twice as many places as it did, of every kind", () => {
    const used = new Set();
    let places = 0;
    for (let seed = 0; seed < 12; seed++) {
        const world = generateWorld(seed);
        for (let row = config.places.ahead; row <= world.rows + config.places.ahead; row++) layPlaces(world, row);
        places += world.places.length;
        for (const { key } of world.places) used.add(key);
    }
    assert.ok(places / 12 >= 95, `${places / 12} a map, against 48 before`);
    assert.deepEqual(LAYOUTS.map(layout => layout.key).filter(key => !used.has(key)), []);
});

test("a map saved before there were new places gets them where nothing has been seen", () => {
    const items = new Map();
    const storage = { getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) };
    const world = generateWorld(3);
    world.placedTo = 400;
    saveGame(storage, world, createRobot());
    assert.equal(loadGame(storage).world.placedTo, 400);

    const [key, text] = [...items][0];
    const data = JSON.parse(text);
    delete data.content;
    items.set(key, JSON.stringify(data));
    assert.equal(loadGame(storage).world.placedTo, 0);
});
