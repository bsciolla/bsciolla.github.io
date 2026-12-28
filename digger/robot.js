import { config } from "./config.js";
import { EMPTY, FLOOR, SAND, WATER, cellIndex, hitCell, isBase, isInside, isSolid, materialAt } from "./world.js";

const steps = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };

export function createRobot() {
    return {
        column: Math.floor((config.baseFirstColumn + config.baseLastColumn) / 2),
        row: 0,
        facing: "down",
        held: [],      // arrow keys currently down, latest last
        queued: null,  // latest key press not acted on yet, so a tap during a move isn't lost
        move: null,    // { column, row, elapsed, duration } while sliding to a neighbouring cell
        dig: null,     // { index, elapsed } while drilling
        cargo: [],     // gem ids on board
        money: 0,
        flashMs: 0,    // while above 0, the cargo counter flashes: a gem was refused
        upgrades: { motors: 0, drill: 0, cargo: 0 },   // levels, see config.upgrades
        waterMs: 0,    // time spent in water since a gem was last washed away
        events: []     // what just happened, for main.js to hand on and then clear:
                       //   { type: "hit" | "broke", index, material }
                       //   { type: "opened", index }  something left this cell
                       //   { type: "base" }           arrived at a base cell
                       //   { type: "washed", index, gem }
    };
}

// The robot's current abilities, from its upgrade levels.
export function stats(robot) {
    return {
        moveMs: config.upgrades.motors[robot.upgrades.motors],
        hitMs: config.upgrades.drill[robot.upgrades.drill],
        cargoSize: config.upgrades.cargo[robot.upgrades.cargo]
    };
}

export function press(robot, direction) {
    release(robot, direction);
    robot.held.push(direction);
    robot.queued = direction;
}

export function release(robot, direction) {
    robot.held = robot.held.filter(other => other !== direction);
}

export function releaseAll(robot) {
    robot.held = [];
    robot.queued = null;
}

// Advances the robot by `ms`. Time left over when a move ends goes to the next action, so a held key
// travels at exactly one cell per move duration whatever the frame rate.
export function update(robot, world, ms) {
    robot.flashMs = Math.max(0, robot.flashMs - ms);
    wash(robot, world, ms);

    let left = ms;
    while (left > 0) {
        if (robot.move) {
            left = slide(robot, world, left);
            continue;
        }

        const direction = robot.queued ?? robot.held.at(-1);
        robot.queued = null;
        if (!direction) {
            robot.dig = null;
            return;
        }

        robot.facing = direction;
        const column = robot.column + steps[direction][0];
        const row = robot.row + steps[direction][1];
        const index = cellIndex(world, column, row);
        if (!isInside(world, column, row) || world.rock[index] === FLOOR) {
            robot.dig = null;
            return;
        }
        if (isSolid(world, index)) {
            // With no room left, gem cells are not drilled at all, so no gem is ever lost.
            if (world.gem[index] && robot.cargo.length >= stats(robot).cargoSize) {
                robot.flashMs = config.flashMs;
                robot.dig = null;
                return;
            }
            left = drill(robot, world, index, left);
            if (isSolid(world, index)) return;
            if (world.gem[index]) {
                robot.cargo.push(world.gem[index]);
                world.gem[index] = 0;
            }
        }
        // Either the way was already free, or the cell has just broken.
        robot.dig = null;
        const wet = world.fluid[index] === WATER || world.fluid[cellIndex(world, robot.column, robot.row)] === WATER;
        const duration = stats(robot).moveMs * (wet ? config.waterSlowdown : 1);
        robot.move = { column, row, elapsed: 0, duration };
    }
}

// Drills a cell for `ms`. Returns the time left over if it breaks, 0 otherwise. Partial progress
// towards the next hit is lost when the drill moves away; hits already made stay with the cell.
function drill(robot, world, index, ms) {
    // Sand that slid into the cell is a new thing to drill.
    const material = materialAt(world, index);
    if (robot.dig?.index !== index || robot.dig.material !== material) robot.dig = { index, material, elapsed: 0 };
    robot.dig.elapsed += ms;

    const { hitMs } = stats(robot);
    while (robot.dig.elapsed >= hitMs) {
        robot.dig.elapsed -= hitMs;
        const broke = hitCell(world, index);
        robot.events.push({ type: broke ? "broke" : "hit", index, material });
        if (broke) {
            robot.events.push({ type: "opened", index });
            return robot.dig.elapsed;
        }
    }
    return 0;
}

function slide(robot, world, ms) {
    const move = robot.move;
    const used = Math.min(ms, move.duration - move.elapsed);
    move.elapsed += used;
    if (move.elapsed >= move.duration) {
        robot.events.push({ type: "opened", index: cellIndex(world, robot.column, robot.row) });
        robot.column = move.column;
        robot.row = move.row;
        robot.move = null;
        if (isBase(robot.column, robot.row)) {
            sell(robot);
            robot.events.push({ type: "base" });
        }
    }
    return ms - used;
}

// Water washes the least valuable gem off the robot every config.washMs spent in it.
function wash(robot, world, ms) {
    const index = cellIndex(world, robot.column, robot.row);
    if (world.fluid[index] !== WATER) return;
    robot.waterMs += ms;
    while (robot.waterMs >= config.washMs) {
        robot.waterMs -= config.washMs;
        if (!robot.cargo.length) continue;
        const worth = gem => config.gems[gem - 1].value;
        const cheapest = robot.cargo.reduce((low, gem) => worth(gem) < worth(low) ? gem : low);
        robot.cargo.splice(robot.cargo.indexOf(cheapest), 1);
        robot.events.push({ type: "washed", index, gem: cheapest });
    }
}

export function sell(robot) {
    for (const gem of robot.cargo) robot.money += config.gems[gem - 1].value;
    robot.cargo = [];
}

// The cells sand may not enter: where the robot is and where it is heading.
export function occupiedCells(robot, world) {
    const cells = [cellIndex(world, robot.column, robot.row)];
    if (robot.move) cells.push(cellIndex(world, robot.move.column, robot.move.row));
    return cells;
}

// Where to draw the robot, in cells: part way between two of them while it moves.
export function position(robot) {
    if (!robot.move) return { column: robot.column, row: robot.row };
    const done = robot.move.elapsed / robot.move.duration;
    return {
        column: robot.column + (robot.move.column - robot.column) * done,
        row: robot.row + (robot.move.row - robot.row) * done
    };
}
