import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { createRobot } from "../digger/robot.js";
import { buy, closeIfAway, createShop, shopKey, tracks, upgradeCost } from "../digger/shop.js";

// A new robot, on the base, with `money`.
function setup(money = 10000) {
    const robot = createRobot();
    robot.money = money;
    return { robot, shop: createShop() };
}

const slide = { column: 0, row: 0, elapsed: 0, duration: 1 };

test("each level has its price, and there is none past the last", () => {
    const { robot } = setup();
    for (const cost of config.upgradeCosts) {
        assert.equal(upgradeCost(robot, "drill"), cost);
        assert.equal(buy(robot, "drill"), true);
    }
    assert.equal(upgradeCost(robot, "drill"), null);
    assert.equal(buy(robot, "drill"), false);
    assert.equal(robot.upgrades.drill, 5);
    assert.equal(robot.money, 10000 - 2660);
});

test("buying needs the money and a robot standing on the base", () => {
    const { robot } = setup(config.upgradeCosts[0] - 1);
    assert.equal(buy(robot, "motors"), false);

    robot.money = config.upgradeCosts[0];
    robot.move = slide;
    assert.equal(buy(robot, "motors"), false);
    robot.move = null;
    robot.row = 1;
    assert.equal(buy(robot, "motors"), false);
    robot.row = 0;
    robot.column = config.baseLastColumn + 1;
    assert.equal(buy(robot, "motors"), false);
    robot.column = config.baseLastColumn;
    assert.equal(buy(robot, "motors"), true);
    assert.equal(robot.money, 0);
    assert.equal(robot.upgrades.motors, 1);
});

test("number keys buy their track, panel open or not", () => {
    const { robot, shop } = setup();
    for (const [n, track] of tracks.entries()) {
        assert.equal(shopKey(shop, robot, String(n + 1)), true);
        assert.equal(robot.upgrades[track], 1);
    }
    assert.equal(shop.open, false);
    shopKey(shop, robot, "Enter");
    shopKey(shop, robot, "1");
    assert.equal(robot.upgrades.motors, 2);
});

test("Enter opens the panel, then arrows choose and Enter buys", () => {
    const { robot, shop } = setup();
    for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "Escape", "a"]) {
        assert.equal(shopKey(shop, robot, key), false);
    }
    assert.equal(shopKey(shop, robot, "Enter"), true);
    assert.equal(shop.open, true);
    assert.equal(robot.money, 10000);

    assert.equal(shopKey(shop, robot, "ArrowUp"), true);
    assert.equal(tracks[shop.choice], "cargo");
    assert.equal(shopKey(shop, robot, "ArrowDown"), true);
    assert.equal(shopKey(shop, robot, "ArrowDown"), true);
    assert.equal(tracks[shop.choice], "drill");
    assert.equal(shopKey(shop, robot, "Enter"), true);
    assert.deepEqual(robot.upgrades, { motors: 0, drill: 1, cargo: 0 });
    assert.equal(shop.open, true);
});

test("Escape closes the panel; left and right close it and still drive", () => {
    const { robot, shop } = setup();
    for (const [key, used] of [["Escape", true], ["ArrowLeft", false], ["ArrowRight", false]]) {
        shopKey(shop, robot, "Enter");
        assert.equal(shopKey(shop, robot, key), used);
        assert.equal(shop.open, false);
    }
});

test("away from the base or moving, the shop takes no key and closes", () => {
    for (const change of [{ row: 1 }, { column: 0 }, { move: slide }]) {
        const { robot, shop } = setup();
        shopKey(shop, robot, "Enter");
        closeIfAway(shop, robot);
        assert.equal(shop.open, true);

        Object.assign(robot, change);
        for (const key of ["1", "Enter", "ArrowUp", "Escape"]) {
            assert.equal(shopKey(shop, robot, key), false);
        }
        assert.equal(robot.money, 10000);
        closeIfAway(shop, robot);
        assert.equal(shop.open, false);
    }
});
