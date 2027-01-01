import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { createRobot, rescue, stats } from "../digger/robot.js";
import { createWorld } from "../digger/world.js";
import {
    baseRows, buy, buyItem, closeIfAway, createMenu, menuKey, pauseRows, repairAll, rescueFee, tracks,
    upgradeCost, baseOrder
} from "../digger/shop.js";

// A new robot, on the base, with `money`.
function setup(money = 10000) {
    const robot = createRobot();
    robot.money = money;
    return { robot, menu: createMenu() };
}

const away = [{ row: 1 }, { column: 0 }, { column: config.baseLastColumn + 1 }, { standing: false }];

// Opens the base menu and goes down to a row.
function select(menu, robot, row) {
    menu.open = null;
    menuKey(menu, robot, "Enter");
    while (menu.rows[menu.choice] !== row) menuKey(menu, robot, "ArrowDown");
}

test("each level of each track has its price, and there is none past the last", () => {
    for (const track of tracks) {
        const levels = config.upgrades[track].length - 1;
        const prices = config.ownUpgradeCosts[track] ?? (levels === 2 ? config.shortUpgradeCosts : config.upgradeCosts);
        assert.equal(prices.length, levels, track);

        const { robot } = setup();
        robot.money = 20000;
        for (const cost of prices) {
            assert.equal(upgradeCost(robot, track), cost, track);
            assert.equal(buy(robot, track), true);
        }
        assert.equal(upgradeCost(robot, track), null);
        assert.equal(buy(robot, track), false);
        assert.equal(robot.upgrades[track], levels);
        assert.equal(robot.money, 20000 - prices.reduce((sum, cost) => sum + cost));
    }
});

test("buying needs the money and a robot standing on the base", () => {
    const { robot } = setup(config.upgradeCosts[0] - 1);
    assert.equal(buy(robot, "motors"), false);
    robot.money = config.upgradeCosts[0];
    for (const change of away) {
        assert.equal(buy({ ...robot, ...change }, "motors"), false);
    }
    robot.column = config.baseLastColumn;
    assert.equal(buy(robot, "motors"), true);
    assert.equal(robot.money, 0);
    assert.equal(robot.upgrades.motors, 1);
});

test("a bigger hull comes with its extra points, the damage staying", () => {
    const { robot } = setup();
    robot.hull = 70;
    buy(robot, "hull");
    assert.equal(stats(robot).maxHull, 120);
    assert.equal(robot.hull, 90);
    buy(robot, "cargo");
    assert.equal(robot.hull, 90);
});

test("items cost their price, up to as many as can be carried", () => {
    for (const [kind, { price, max }] of Object.entries(config.items)) {
        const { robot } = setup(price * (max + 1));
        for (let n = 1; n <= max; n++) {
            assert.equal(buyItem(robot, kind), true);
            assert.equal(robot.items[kind], n);
        }
        assert.equal(buyItem(robot, kind), false);
        assert.equal(robot.money, price);

        robot.items[kind] = 0;
        for (const change of away) assert.equal(buyItem({ ...robot, ...change }, kind), false);
        robot.money = price - 1;
        assert.equal(buyItem(robot, kind), false);
        assert.equal(robot.items[kind], 0);
    }
});

test("repairs restore as much hull as the money allows", () => {
    const { robot } = setup(100);
    assert.equal(repairAll(robot), false, "nothing to repair");

    robot.hull = 40;
    assert.equal(repairAll(robot), true);
    assert.equal(robot.hull, 100);
    assert.equal(robot.money, 100 - 60 * config.repairPrice);

    robot.hull = 10;
    assert.equal(repairAll(robot), true);
    assert.equal(robot.hull, 10 + 40 / config.repairPrice);
    assert.equal(robot.money, 0);
    assert.equal(repairAll(robot), false, "no money");

    robot.money = 100;
    for (const change of away.filter(change => change.standing !== false)) {
        assert.equal(repairAll({ ...robot, ...change }), false);
    }
    assert.equal(robot.money, 100);
    assert.equal(repairAll({ ...robot, standing: false }), true, "hopping on the base");
});

test("the rescue fee shown is the one taken", () => {
    for (const [money, row] of [[500, 40], [10, 40], [0, 0]]) {
        const { robot } = setup(money);
        robot.row = row;
        const fee = rescueFee(robot);
        assert.equal(fee, Math.min(money, config.rescueFee + row));
        rescue(robot, createWorld(1));
        assert.equal(robot.money, money - fee);
    }
});

test("Escape opens the pause menu anywhere, and closes whatever is open", () => {
    for (const change of [{}, ...away]) {
        const { robot, menu } = setup();
        Object.assign(robot, change);
        assert.deepEqual(menuKey(menu, robot, "Escape"), { used: true });
        assert.equal(menu.open, "pause");
        assert.deepEqual(menuKey(menu, robot, "Escape"), { used: true });
        assert.equal(menu.open, null);
    }
    const { robot, menu } = setup();
    menuKey(menu, robot, "Enter");
    menuKey(menu, robot, "Escape");
    assert.equal(menu.open, null);
});

test("the pause menu takes every key, and Enter picks a row", () => {
    const { robot, menu } = setup();
    menuKey(menu, robot, "Escape");
    for (const key of ["ArrowLeft", "ArrowRight", "r", "c", "q", "a", " "]) {
        assert.deepEqual(menuKey(menu, robot, key), { used: true });
        assert.equal(menu.open, "pause");
    }
    assert.equal(pauseRows[menu.choice], "continue");
    assert.deepEqual(menuKey(menu, robot, "Enter"), { used: true });
    assert.equal(menu.open, null);

    menuKey(menu, robot, "Escape");
    menuKey(menu, robot, "ArrowDown");
    assert.deepEqual(menuKey(menu, robot, "Enter"), { used: true, action: "rescue" });
    assert.equal(menu.open, null);

    // It comes back on Continue, and arrows go round.
    menuKey(menu, robot, "Escape");
    assert.equal(menu.choice, 0);
    menuKey(menu, robot, "ArrowUp");
    assert.deepEqual(menuKey(menu, robot, "Enter"), { used: true, action: "newNightmare" });
    assert.equal(menu.open, "pause", "still paused if the new world is not confirmed");
    for (const action of ["newHard", "newWorld"]) {
        menuKey(menu, robot, "ArrowUp");
        assert.deepEqual(menuKey(menu, robot, "Enter"), { used: true, action });
        assert.equal(menu.open, "pause");
    }
    assert.equal(robot.money, 10000);
});

test("Enter opens the base menu, at the base only", () => {
    const { robot, menu } = setup();
    for (const key of ["ArrowUp", "ArrowDown", "ArrowLeft", "r", "c", "a"]) {
        assert.deepEqual(menuKey(menu, robot, key), { used: false });
        assert.equal(menu.open, null);
    }
    for (const change of away) {
        assert.deepEqual(menuKey(menu, { ...robot, ...change }, "Enter"), { used: false });
        assert.equal(menu.open, null);
    }
    assert.deepEqual(menuKey(menu, robot, "Enter"), { used: true });
    assert.equal(menu.open, "base");
    assert.equal(baseRows[menu.choice], "repair");
    assert.equal(robot.money, 10000);
});

test("the base menu lists repair, the upgrades and the items, and Enter buys", () => {
    assert.deepEqual(baseRows, ["repair", ...tracks, "kit", "charge", "ladder", "plateau", "teleporter"]);
    const { robot, menu } = setup();
    robot.hull = 50;
    select(menu, robot, "repair");
    assert.deepEqual(menuKey(menu, robot, "Enter"), { used: true });
    assert.equal(robot.hull, 100);

    for (const track of tracks) {
        select(menu, robot, track);
        assert.deepEqual(menuKey(menu, robot, "Enter"), { used: true });
        assert.equal(robot.upgrades[track], 1, track);
    }
    for (const kind of ["kit", "charge", "ladder", "plateau", "teleporter"]) {
        select(menu, robot, kind);
        menuKey(menu, robot, "Enter");
        assert.equal(robot.items[kind], 1, kind);
    }
    assert.equal(menu.open, "base");

    // Up from the first row is the last one.
    menu.choice = 0;
    menuKey(menu, robot, "ArrowUp");
    assert.equal(menu.choice, baseRows.length - 1);
});

test("left and right close the base menu and still drive; other keys pass through", () => {
    for (const key of ["ArrowLeft", "ArrowRight"]) {
        const { robot, menu } = setup();
        menuKey(menu, robot, "Enter");
        for (const other of ["r", "c", "q"]) {
            assert.deepEqual(menuKey(menu, robot, other), { used: false });
            assert.equal(menu.open, "base");
        }
        assert.deepEqual(menuKey(menu, robot, key), { used: false });
        assert.equal(menu.open, null);
    }
});

test("the base menu closes once the robot has left the base", () => {
    for (const change of away) {
        const { robot, menu } = setup();
        menuKey(menu, robot, "Enter");
        closeIfAway(menu, robot);
        assert.equal(menu.open, "base");

        Object.assign(robot, change);
        closeIfAway(menu, robot);
        assert.equal(menu.open, null);
    }
    // The pause menu stays wherever the robot is.
    const { robot, menu } = setup();
    menuKey(menu, robot, "Escape");
    robot.row = 20;
    closeIfAway(menu, robot);
    assert.equal(menu.open, "pause");
});

test("the base menu opens sorted by price, repair first and what is maxed last", () => {
    const { robot, menu } = setup();
    robot.upgrades.motors = config.upgrades.motors.length - 1;
    robot.items.kit = config.items.kit.max;
    menuKey(menu, robot, "Enter");
    assert.equal(menu.rows[0], "repair");
    assert.deepEqual(menu.rows.slice(-2), ["motors", "kit"]);
    const price = row => tracks.includes(row) ? upgradeCost(robot, row) : config.items[row].price;
    const prices = menu.rows.slice(1, -2).map(price);
    assert.deepEqual(prices, [...prices].sort((a, b) => a - b));

    const order = [...menu.rows];
    menu.choice = 1;
    menuKey(menu, robot, "Enter");
    assert.deepEqual(menu.rows, order, "buying doesn't move the rows");
    assert.notDeepEqual(baseOrder(robot), []);
});

test("page keys jump in the base menu and stop at the ends", () => {
    const { robot, menu } = setup();
    menuKey(menu, robot, "Enter");
    menuKey(menu, robot, "PageUp");
    assert.equal(menu.choice, 0);
    menuKey(menu, robot, "PageDown");
    assert.equal(menu.choice, 5);
    for (let n = 0; n < 4; n++) menuKey(menu, robot, "PageDown");
    assert.equal(menu.choice, baseRows.length - 1);
});
