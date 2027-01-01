import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { createWorld } from "../digger/world.js";
import { createRobot, place } from "../digger/robot.js";
import { clearSave, loadGame, saveGame, takeDifficulty } from "../digger/save.js";

function fakeStorage() {
    const items = new Map();
    return {
        items,
        getItem: key => items.get(key) ?? null,
        setItem: (key, value) => items.set(key, String(value)),
        removeItem: key => items.delete(key)
    };
}

const grids = ["rock", "gem", "fluid", "hitsDone", "revealed", "built", "crack"];

test("a saved game comes back, without what was in progress", () => {
    const storage = fakeStorage();
    const world = createWorld(123456);
    world.rock[700] = 0;
    world.rock[704] = config.rocks.length;
    world.gem[701] = 5;
    world.fluid[700] = 2;
    world.hitsDone[702] = 7;
    world.revealed[703] = 1;
    world.built[700] = 3;
    world.crack[702] = 9;
    world.visible[703] = 1;
    world.portals = [{ a: 700, b: 710 }, { a: 720, b: null }];
    world.placedTo = 48;
    const kept = {
        column: 12, row: 40, facing: "left", cargo: [1, 5, 2], money: 345, hull: 137, lives: 2,
        record: 52, zones: 3, waterMs: 1234.5,
        upgrades: { motors: 1, drill: 2, cargo: 5, hull: 2, armour: 4, shocks: 3, jump: 2, claws: 1, jetpack: 2, laser: 3, lamp: 1, shield: 2 },
        items: { kit: 3, charge: 4, ladder: 2, plateau: 1, teleporter: 2 },
        jetUsed: 2, gripUsed: 1, laserUsed: 3
    };
    const robot = Object.assign(createRobot(), structuredClone(kept));
    robot.held = ["left"];
    robot.vx = 3;
    robot.events = [{ type: "base" }];

    saveGame(storage, world, robot);
    const loaded = loadGame(storage);

    assert.equal(loaded.world.seed, world.seed);
    for (const name of grids) assert.deepEqual(loaded.world[name], world[name], name);
    assert.equal(loaded.world.visible[703], 0);
    assert.deepEqual(loaded.world.portals, world.portals);
    assert.equal(loaded.world.placedTo, 48);
    const expected = Object.assign(createRobot(), kept);
    place(expected, kept.column, kept.row);
    assert.deepEqual(loaded.robot, expected);

    clearSave(storage);
    assert.equal(loadGame(storage), null);
});

test("corrupt data or another version loads as null", () => {
    const storage = fakeStorage();
    saveGame(storage, createWorld(1), createRobot());
    const [key, text] = [...storage.items][0];
    assert.equal(key, "digger-save");
    assert.equal(JSON.parse(text).version, 2);
    assert.ok(loadGame(storage));

    const spoil = [
        data => { data.version = 1; },
        data => { data.version++; },
        data => { delete data.seed; },
        data => { delete data.rock; },
        data => { delete data.hitsDone; },
        data => { data.gem = data.gem.slice(0, 100); },
        data => { data.fluid = "not base64!"; },
        data => { data.rock = btoa(String.fromCharCode(config.rocks.length + 1).repeat(atob(data.rock).length)); },
        data => { delete data.robot; },
        data => { data.robot.column = -1; },
        data => { data.robot.row = config.rows; },
        data => { data.robot.facing = "north"; },
        data => { data.robot.cargo = [99]; },
        data => { data.robot.cargo = ["1"]; },
        data => { data.robot.money = "lots"; },
        data => { data.robot.upgrades.drill = 6; },
        data => { data.robot.upgrades.lamp = 3; },
        data => { delete data.robot.upgrades.shield; },
        data => { delete data.robot.items; },
        data => { data.robot.items.kit = config.items.kit.max + 1; },
        data => { data.robot.items.charge = -1; },
        data => { data.robot.hull = 0; },
        data => { data.robot.hull = 101; },
        data => { delete data.robot.hull; },
        data => { data.robot.lives = 0; },
        data => { data.robot.lives = config.lives + 1; },
        data => { data.robot.record = -1; },
        data => { data.robot.zones = 0; },
        data => { data.robot.zones = config.zones.length + 1; },
        data => { data.robot.waterMs = -1; }
    ];
    for (const change of spoil) {
        const data = JSON.parse(text);
        change(data);
        storage.items.set(key, JSON.stringify(data));
        assert.equal(loadGame(storage), null, String(change));
    }
    for (const junk of ["", "not json", "null", "42", "{}", text.slice(0, 200)]) {
        storage.items.set(key, junk);
        assert.equal(loadGame(storage), null, junk);
    }
});

test("a save from before ladders and plateaus still loads", () => {
    const storage = fakeStorage();
    saveGame(storage, createWorld(1), createRobot());
    const [key, text] = [...storage.items][0];
    const data = JSON.parse(text);
    delete data.built;
    delete data.crack;
    delete data.robot.items.ladder;
    delete data.robot.items.plateau;
    delete data.robot.upgrades.claws;
    delete data.robot.upgrades.jetpack;
    delete data.robot.upgrades.armour;
    storage.items.set(key, JSON.stringify(data));
    const loaded = loadGame(storage);
    assert.equal(loaded.robot.items.ladder, 0);
    assert.ok(loaded.world.built.every(value => value === 0));
});

test("without storage, or with one that throws, nothing breaks", () => {
    const fail = () => { throw new Error("quota or private mode"); };
    for (const storage of [null, undefined, { getItem: fail, setItem: fail, removeItem: fail }]) {
        saveGame(storage, createWorld(1), createRobot());
        clearSave(storage);
        assert.equal(loadGame(storage), null);
    }
});

test("a difficulty is asked for once, and stays through a save", () => {
    const storage = fakeStorage();
    assert.equal(takeDifficulty(storage), "normal");
    for (const difficulty of ["hard", "nightmare"]) {
        clearSave(storage, difficulty);
        assert.equal(takeDifficulty(storage), difficulty);
        assert.equal(takeDifficulty(storage), "normal");

        const robot = createRobot(difficulty);
        place(robot, 10, 0);
        saveGame(storage, createWorld(1), robot);
        assert.equal(loadGame(storage).robot.difficulty, difficulty);
        assert.equal(loadGame(storage).robot.lives, config.difficulties[difficulty].lives);
    }
});

test("a nightmare begun with a single life gets them all, and later losses stay", () => {
    const storage = fakeStorage();
    const robot = createRobot("nightmare");
    place(robot, 10, 0);
    robot.lives = 1;
    saveGame(storage, createWorld(1), robot);
    assert.equal(loadGame(storage).robot.lives, 1);

    const [key, text] = [...storage.items][0];
    const data = JSON.parse(text);
    data.content = 2;
    storage.setItem(key, JSON.stringify(data));
    assert.equal(loadGame(storage).robot.lives, 3);
});

test("a game saved as a nightmare before there were two levels is a hard one", () => {
    const storage = fakeStorage();
    const robot = createRobot();
    place(robot, 10, 0);
    saveGame(storage, createWorld(1), robot);
    const [key, text] = [...storage.items][0];
    const data = JSON.parse(text);
    delete data.robot.difficulty;
    data.robot.nightmare = true;
    storage.setItem(key, JSON.stringify(data));
    assert.equal(loadGame(storage).robot.difficulty, "hard");
});
