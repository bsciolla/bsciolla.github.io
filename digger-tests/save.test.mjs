import { test } from "node:test";
import assert from "node:assert/strict";
import { createWorld } from "../digger/world.js";
import { createRobot } from "../digger/robot.js";
import { clearSave, loadGame, saveGame } from "../digger/save.js";

function fakeStorage() {
    const items = new Map();
    return {
        items,
        getItem: key => items.get(key) ?? null,
        setItem: (key, value) => items.set(key, String(value)),
        removeItem: key => items.delete(key)
    };
}

const grids = ["rock", "gem", "fluid", "hitsNeeded", "hitsDone", "revealed"];

test("a saved game comes back, without what was in progress", () => {
    const storage = fakeStorage();
    const world = createWorld(123456);
    world.rock[700] = 0;
    world.gem[701] = 5;
    world.fluid[700] = 2;
    world.hitsNeeded[702] = 33;
    world.hitsDone[702] = 7;
    world.revealed[703] = 1;
    const robot = createRobot();
    Object.assign(robot, { column: 12, row: 40, facing: "left", cargo: [1, 5, 2], money: 345, waterMs: 1234.5 });
    robot.upgrades = { motors: 1, drill: 2, cargo: 5 };
    robot.held = ["left"];
    robot.move = { column: 11, row: 40, elapsed: 1, duration: 2 };
    robot.events = [{ type: "base" }];

    saveGame(storage, world, robot);
    const loaded = loadGame(storage);

    assert.equal(loaded.world.seed, world.seed);
    for (const name of grids) assert.deepEqual(loaded.world[name], world[name], name);
    assert.deepEqual(loaded.robot, {
        ...createRobot(),
        column: 12, row: 40, facing: "left", cargo: [1, 5, 2], money: 345, waterMs: 1234.5,
        upgrades: { motors: 1, drill: 2, cargo: 5 }
    });

    clearSave(storage);
    assert.equal(loadGame(storage), null);
});

test("corrupt data or another version loads as null", () => {
    const storage = fakeStorage();
    saveGame(storage, createWorld(1), createRobot());
    const [key, text] = [...storage.items][0];
    assert.equal(key, "digger-save");

    const spoil = [
        data => { data.version++; },
        data => { delete data.seed; },
        data => { delete data.rock; },
        data => { data.gem = data.gem.slice(0, 100); },
        data => { data.fluid = "not base64!"; },
        data => { data.rock = btoa("\x09".repeat(atob(data.rock).length)); },
        data => { delete data.robot; },
        data => { data.robot.column = -1; },
        data => { data.robot.facing = "north"; },
        data => { data.robot.cargo = [99]; },
        data => { data.robot.money = "lots"; },
        data => { data.robot.upgrades.drill = 6; }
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

test("without storage, or with one that throws, nothing breaks", () => {
    const fail = () => { throw new Error("quota or private mode"); };
    for (const storage of [null, undefined, { getItem: fail, setItem: fail, removeItem: fail }]) {
        saveGame(storage, createWorld(1), createRobot());
        clearSave(storage);
        assert.equal(loadGame(storage), null);
    }
});
