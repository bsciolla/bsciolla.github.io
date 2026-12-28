import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, FLOOR, ROCK, cellIndex, createWorld, damage, hitCell } from "../digger/world.js";
import { createRobot, place, press, release, update } from "../digger/robot.js";

const hitMs = config.upgrades.drill[0];

// A robot on the surface, away from the base, above a clay cell (two hits).
function setup() {
    const world = createWorld(1);
    const robot = createRobot();
    place(robot, 10, 0);
    const below = cellIndex(world, 10, 1);
    world.rock[below] = ROCK.clay;
    return { world, robot, below };
}

test("every rock takes its own fixed number of hits", () => {
    for (const rock of config.rocks) {
        const world = createWorld(1);
        const index = cellIndex(world, 3, 3);
        world.rock[index] = ROCK[rock.key];
        let hits = 1;
        while (!hitCell(world, index)) hits++;
        assert.equal(hits, rock.hits, rock.key);
        assert.equal(world.rock[index], EMPTY);
        assert.equal(world.hitsDone[index], 0);
    }
});

test("a rock breaks after its hits, then the robot drops in", () => {
    const { world, robot, below } = setup();
    press(robot, "down");
    update(robot, world, hitMs * 2 - 1);
    assert.equal(world.rock[below], ROCK.clay);
    assert.equal(damage(world, below), 0.5);

    update(robot, world, 1);
    assert.equal(world.rock[below], EMPTY);
    release(robot, "down");
    update(robot, world, 1000);
    assert.equal(robot.row, 1);
});

test("hits stay with the cell after letting go", () => {
    const { world, robot, below } = setup();
    press(robot, "down");
    update(robot, world, hitMs);
    release(robot, "down");
    update(robot, world, 1000);
    assert.equal(world.hitsDone[below], 1);

    press(robot, "down");
    update(robot, world, hitMs);
    assert.equal(world.rock[below], EMPTY);
});

test("the floor can't be broken", () => {
    const world = createWorld(1);
    const robot = createRobot();
    place(robot, 10, config.rows - 2);
    world.rock[cellIndex(world, 10, robot.row)] = EMPTY;
    press(robot, "down");
    update(robot, world, 60000);
    assert.equal(robot.row, config.rows - 2);
    assert.equal(world.rock[cellIndex(world, 10, config.rows - 1)], FLOOR);
});
