import test from "node:test";
import assert from "node:assert/strict";

import { config } from "../digger/config.js";
import { generateWorld } from "../digger/generate.js";
import { EMPTY, ROCK, SAND, WATER, cellIndex, createWorld, isSolid } from "../digger/world.js";
import { FINDS, placeFinds } from "../digger/finds.js";
import { FOLK, createTalk, farewell, folkNear, giftWords, greet, placeFolk, settle, talking, talkKey } from "../digger/folk.js";
import { LAYOUTS, enterPlace, layPlaces, placesWanted, planOf, stamp } from "../digger/layouts.js";
import { RANKS, drawBehind, drawFront, drawUnder, drillTints, lookOf, rankOf } from "../digger/look.js";
import { createRobot, place, takeFind, update } from "../digger/robot.js";
import { createRng } from "../digger/rng.js";
import { loadGame, saveGame } from "../digger/save.js";

const worlds = Array.from({ length: 30 }, (_, seed) => generateWorld(seed));
const unique = list => new Set(list).size === list.length;
const held = grid => [...grid].filter(Boolean).sort((a, b) => a - b);
const everyId = list => list.map((_, n) => n + 1);

// A small world of plain soil with an open corridor along row 5.
function corridor() {
    const world = createWorld(1);
    world.rock.fill(ROCK.soil);
    for (let column = 0; column < world.columns; column++) {
        world.rock[column] = EMPTY;
        world.rock[cellIndex(world, column, 5)] = EMPTY;
    }
    world.revealed.fill(1);
    return world;
}

function standingAt(column, row) {
    const robot = createRobot();
    place(robot, column, row);
    return robot;
}

test("there are 50 curios, all different and worth something", () => {
    assert.equal(FINDS.length, 50);
    assert.ok(unique(FINDS.map(find => find.name)));
    assert.ok(unique(FINDS.map(find => find.icon)));
    for (const find of FINDS) {
        assert.ok(find.value > 0 && find.note && find.fromRow < find.toRow && find.toRow < config.rows);
    }
});

test("there are 50 people to meet, with something of each mood to say", () => {
    assert.equal(FOLK.length, 50);
    assert.ok(unique(FOLK.map(one => one.name)));
    assert.deepEqual([...new Set(FOLK.map(one => one.mood))].sort(), ["english", "funny", "surprising", "touching"]);
    for (const one of FOLK) {
        assert.ok(one.lines.length >= 2 && one.lines.every(line => line.length > 0 && line.length <= 160), one.name);
        for (const [kind, amount] of Object.entries(one.gift ?? {})) {
            assert.ok(kind === "money" || kind === "hull" || kind in config.items, one.name);
            assert.ok(amount > 0);
        }
    }
});

test("there are many kinds of room, drawn square, with their spots on a floor", () => {
    assert.equal(LAYOUTS.length, 58);
    assert.ok(unique(LAYOUTS.map(layout => layout.key)));
    assert.ok(LAYOUTS.every(({ rows }) => rows[0] < rows[1]));
    // The hand-drawn ones; places.test.mjs checks those drawn as they go.
    for (const { key, plan } of LAYOUTS.filter(layout => layout.plan)) {
        assert.ok(plan.every(line => line.length === plan[0].length), key);
        assert.ok(plan.every(line => /^[-#.$*@BRLCFGHIOSWMPXTKQYAENJU=|]+$/.test(line)), key);
        plan.forEach((line, y) => {
            [...line].forEach((mark, x) => {
                if (mark === "*" || mark === "@") assert.ok(!"-.*@SWMP|".includes(plan[y + 1][x]), `${key} ${x},${y}`);
            });
        });
    }
});

test("a map holds only a few curios and people, far apart, and no room at first", () => {
    const screens = config.columns * config.rows / (config.viewWidth * config.viewHeight / config.cellSize ** 2);
    const most = Math.floor(screens / config.generation.screensPerFind);
    assert.equal(most, 17);
    for (const world of worlds) {
        for (const grid of [world.find, world.folk]) {
            const rows = [];
            grid.forEach((id, index) => { if (id) rows.push(Math.floor(index / world.columns)); });
            assert.ok(rows.length >= 1 && rows.length <= most, `${rows.length} in seed ${world.seed}`);
            assert.ok(unique(held(grid)));
            rows.forEach((row, n) => assert.ok(!n || row - rows[n - 1] > config.viewHeight / config.cellSize,
                `two on a screen, seed ${world.seed}`));
        }
        assert.deepEqual(world.places, []);
    }
});

test("which ones turn up is luck, and any of them can", () => {
    const finds = new Set();
    const folk = new Set();
    for (let seed = 0; seed < 400; seed++) {
        const world = corridor();
        const random = createRng(seed);
        placeFolk(world, random);
        placeFinds(world, random);
        for (const id of held(world.find)) finds.add(id);
        for (const id of held(world.folk)) folk.add(id);
    }
    assert.equal(finds.size, FINDS.length);
    assert.equal(folk.size, FOLK.length);
});

test("people stand on something in the open, and curios can be got at", () => {
    const lost = [ROCK.rubble, ROCK.loose, ROCK.boulder];   // embedded ones never start in these
    for (const world of worlds) {
        world.folk.forEach((id, index) => {
            if (!id) return;
            assert.equal(world.rock[index], EMPTY);
            assert.ok(world.fluid[index] !== SAND && world.fluid[index] !== WATER);
            assert.ok(isSolid(world, index + world.columns), `${FOLK[id - 1].name}, seed ${world.seed}`);
            assert.equal(world.find[index], 0);
        });
        world.find.forEach((id, index) => {
            if (id) assert.ok(!lost.includes(world.rock[index]) && world.rock[index] !== ROCK.obsidian);
        });
    }
});

test("rooms are laid as the robot goes down, to the density wanted, out of sight", () => {
    const { cellsPerPlace, bandRows, fromRow, ahead } = config.places;
    for (let seed = 0; seed < 4; seed++) {
        const world = generateWorld(seed);
        const curios = held(world.find).length;
        const folk = held(world.folk).length;
        world.revealed.fill(1, 0, 40 * world.columns);
        const seen = world.rock.slice(0, 40 * world.columns);
        const cells = layPlaces(world, ahead);
        assert.deepEqual(world.rock.slice(0, 40 * world.columns), seen, "what was seen stays");
        assert.ok(cells.every(index => !world.revealed[index]));
        assert.ok(world.placedTo >= ahead && world.placedTo < ahead + bandRows);
        layPlaces(world, world.rows);
        const wanted = placesWanted(world.rows, world.columns);
        assert.ok(world.places.length >= 0.7 * wanted && world.places.length <= wanted, `${world.places.length} of ${wanted}`);
        assert.equal(held(world.find).length, curios, "curios only move");
        assert.equal(held(world.folk).length, folk);
        const again = layPlaces(world, world.rows);
        assert.equal(again.length, 0);
    }
});

test("rooms keep clear of each other and draw what their plan says", () => {
    for (const world of worlds) {
        layPlaces(world, world.rows);
        world.places.forEach((a, n) => {
            for (const b of world.places.slice(n + 1)) {
                const apart = a.left > b.left + b.width || b.left > a.left + a.width
                    || a.top > b.top + b.height || b.top > a.top + a.height;
                assert.ok(apart, `${a.key} on ${b.key}, seed ${world.seed}`);
            }
        });
    }
    const world = createWorld(2);
    world.rock.fill(ROCK.soil);
    for (const layout of LAYOUTS) {
        const result = { cells: [], finds: [], folk: [], slump: [], gems: config.gems.map(() => 0) };
        const plan = planOf(layout, createRng(1), layout.rows[0]);
        stamp(world, layout, 1, layout.rows[0], false, result, plan);
        assert.equal(result.cells.length, plan.length * plan[0].length);
        assert.equal(result.gems.reduce((sum, count) => sum + count, 0),
            Math.ceil((plan.join("").split("$").length - 1) * config.places.gemShare), layout.key);
    }
});

test("walking into a room names it once", () => {
    const world = corridor();
    world.places.push({ key: "chimney", left: 10, top: 4, width: 6, height: 3, seen: false });
    const robot = standingAt(9, 5);
    assert.equal(enterPlace(world, robot), null);
    robot.column = 12;
    assert.equal(enterPlace(world, robot), "The Chimney");
    assert.equal(enterPlace(world, robot), null);
});

test("a curio pays when the robot gets to it, and only once", () => {
    const world = corridor();
    const robot = standingAt(10, 5);
    const index = cellIndex(world, 10, 5);
    world.find[index] = 1;
    update(robot, world, 16);
    assert.equal(world.find[index], 0);
    assert.equal(robot.money, FINDS[0].value);
    assert.deepEqual(robot.found, [1]);
    assert.ok(robot.events.some(event => event.type === "found" && event.id === 1));
    takeFind(robot, world, index);
    assert.equal(robot.money, FINDS[0].value);
});

test("someone beside the robot talks, gives a present once, and is gone", () => {
    const world = corridor();
    const robot = standingAt(10, 5);
    assert.equal(folkNear(world, robot), null);
    const index = cellIndex(world, 11, 5);
    const id = FOLK.findIndex(one => one.gift?.money) + 1;
    world.folk[index] = id;
    assert.equal(folkNear(world, robot), index);

    const talk = createTalk();
    greet(talk, index);
    assert.ok(!talkKey(talk, robot, world, "ArrowLeft"));
    for (let n = 0; n < FOLK[id - 1].lines.length; n++) {
        assert.ok(talking(talk));
        assert.ok(talkKey(talk, robot, world, "Enter"));
    }
    assert.ok(!talking(talk));
    assert.equal(world.folk[index], 0);
    assert.equal(robot.money, FOLK[id - 1].gift.money);
    assert.deepEqual(robot.met, [id]);
    farewell(robot, world, index);
    assert.equal(robot.money, FOLK[id - 1].gift.money);
});

test("nobody talks through the corner of two walls", () => {
    const world = corridor();
    const robot = standingAt(10, 5);
    const corner = cellIndex(world, 11, 4);
    world.rock[corner] = EMPTY;
    world.folk[corner] = 1;
    world.rock[cellIndex(world, 11, 5)] = ROCK.soil;
    assert.equal(folkNear(world, robot), null);
    world.rock[cellIndex(world, 11, 5)] = EMPTY;
    assert.equal(folkNear(world, robot), corner);
});

test("presents keep within what the robot can hold", () => {
    const world = corridor();
    const robot = standingAt(10, 5);
    robot.items.kit = config.items.kit.max;
    const index = cellIndex(world, 11, 5);
    world.folk[index] = FOLK.findIndex(one => one.gift?.kit) + 1;
    farewell(robot, world, index);
    assert.equal(robot.items.kit, config.items.kit.max);
    assert.equal(giftWords({ money: 5 }), "+5 money");
    assert.equal(giftWords(undefined), "");
});

test("whoever stood on what went away comes down, and so does a curio", () => {
    const world = corridor();
    const column = 8;
    const at = row => cellIndex(world, column, row);
    world.folk[at(5)] = 3;
    for (const row of [6, 7, 8]) world.rock[at(row)] = EMPTY;
    settle(world, at(6));
    assert.equal(world.folk[at(5)], 0);
    assert.equal(world.folk[at(8)], 3);

    world.find[at(3)] = 7;   // still set in the rock over the corridor
    settle(world, at(4));
    assert.equal(world.find[at(3)], 7);
});

test("curios are placed only where allowed", () => {
    const world = corridor();
    world.rows = config.rows;
    const only = index => index % 2 === 0;
    placeFinds(world, world.random, [], only);
    world.find.forEach((id, index) => { if (id) assert.ok(only(index)); });
});

test("the robot's looks follow what is fitted to it and what it has done", () => {
    const robot = createRobot();
    const plain = lookOf(robot);
    assert.equal(plain.rank, 0);
    assert.equal(rankOf({ ...robot, upgrades: { ...robot.upgrades, cargo: 1 } }), 1);   // the first upgrade shows
    for (const track of Object.keys(robot.upgrades)) {
        robot.upgrades[track] = 1;
        assert.notDeepEqual(lookOf(robot), plain, track);
        robot.upgrades[track] = 0;
    }
    for (const track of Object.keys(robot.upgrades)) robot.upgrades[track] = config.upgrades[track].length - 1;
    assert.equal(rankOf(robot), RANKS.length - 1);
    assert.ok(lookOf(robot).drill < drillTints.length);
    robot.met = everyId(FOLK);
    robot.found = everyId(FINDS);
    assert.equal(lookOf(robot).hat, 3);
    assert.equal(lookOf(robot).flag, 3);
});

test("every look can be drawn", () => {
    const pen = new Proxy({}, { get: (_, name, self) => (...args) => {
        assert.ok(args.flat().every(value => typeof value !== "number" || Number.isFinite(value)), String(name));
        return self;
    } });
    for (let level = 0; level <= 5; level++) {
        const look = { rank: level, drill: level, wheels: level % 3, pack: level, plates: level, springs: level,
            pistons: level, claws: level, jets: level % 3, lamp: level % 3, shield: level % 3,
            hat: level % 4, flag: level % 4 };
        for (const draw of [drawBehind, drawUnder, drawFront]) draw(pen, look);
    }
});

test("curios, people and rooms survive a save", () => {
    const world = generateWorld(5);
    const robot = createRobot();
    robot.found = [1, 2];
    robot.met = [3];
    const store = new Map();
    const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
    layPlaces(world, world.rows);
    world.places[0].seen = true;
    saveGame(storage, world, robot);
    const loaded = loadGame(storage);
    assert.ok(loaded);
    assert.deepEqual(loaded.world.find, world.find);
    assert.deepEqual(loaded.world.folk, world.folk);
    assert.deepEqual(loaded.world.places, world.places);
    assert.deepEqual(loaded.robot.found, [1, 2]);
    assert.deepEqual(loaded.robot.met, [3]);

    // A save from before there were any gets them where the player has not been.
    const [key] = store.keys();
    const data = JSON.parse(store.get(key));
    for (const name of ["find", "folk"]) delete data[name];
    delete data.places;
    delete data.robot.found;
    delete data.robot.met;
    store.set(key, JSON.stringify(data));
    const old = loadGame(storage);
    assert.ok(old);
    for (const grid of [old.world.find, old.world.folk]) assert.ok(held(grid).length >= 1 && held(grid).length <= 17);
    assert.deepEqual(old.robot.found, []);
});

test("a robot saved on a shallower map moves to a new one with all it owns", () => {
    const world = generateWorld(5);
    const robot = createRobot();
    robot.money = 1234;
    robot.upgrades.drill = 3;
    robot.items.charge = 2;
    robot.found = [1, 2];
    const store = new Map();
    const storage = { getItem: key => store.get(key) ?? null, setItem: (key, value) => store.set(key, value) };
    saveGame(storage, world, robot);
    const [key] = store.keys();
    const data = JSON.parse(store.get(key));
    for (const name of ["rock", "gem", "fluid", "hitsDone", "revealed", "built", "crack", "find", "folk"]) {
        data[name] = btoa("\0".repeat(config.columns * 128));
    }
    Object.assign(data.robot, { row: 120, record: 126, zones: 4 });
    store.set(key, JSON.stringify(data));

    const loaded = loadGame(storage);
    assert.equal(loaded.world, null);
    assert.equal(loaded.robot.money, 1234);
    assert.equal(loaded.robot.upgrades.drill, 3);
    assert.equal(loaded.robot.items.charge, 2);
    assert.deepEqual(loaded.robot.found, [1, 2]);
    assert.deepEqual([loaded.robot.row, loaded.robot.record, loaded.robot.zones], [0, 0, 1]);
});
