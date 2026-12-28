// Falling rubble, exploding gas shale and charges. main.js hands every event of the robot to notice(),
// then calls updateHazards() each frame; the renderer reads the four lists.
import { config } from "./config.js";
import { EMPTY, FLOOR, ROCK, SAND, WATER, breakCell, cellIndex, isInside, isSolid, materialAt, rockAt } from "./world.js";
import { hurt, occupiedCells } from "./robot.js";

export function createHazards() {
    return {
        charges: [],   // { index, left }     ms before it goes off
        shaking: [],   // { index, left }     rubble about to fall
        falling: [],   // { index, elapsed }  rubble falling: it stays in world.rock at `index`
        pending: []    // { index, left }     gas shale about to go off
    };
}

export function notice(hazards, world, event) {
    if (event.type === "charge") {
        hazards.charges.push({ index: event.index, left: config.items.charge.fuseMs });
    } else if (event.type === "broke") {
        // Shale broken by its own blast has already gone off.
        if (event.material === "gas" && !event.blast) ignite(hazards, event.index, 0);
        for (const index of around(world, event.index)) shake(hazards, world, index);
    }
}

export function updateHazards(hazards, world, ms, robot) {
    // The drill may have broken a shaking or falling rock since last time.
    const stillThere = rock => world.rock[rock.index] === ROCK.rubble;
    hazards.shaking = hazards.shaking.filter(stillThere);
    hazards.falling = hazards.falling.filter(stillThere);
    passUnder(hazards, world, robot);

    let left = ms;
    do {
        // No further than the next thing due, so that delays hold whatever the frame rate.
        const step = Math.min(left, nextDue(hazards));
        left -= step;
        for (const list of [hazards.charges, hazards.pending, hazards.shaking]) {
            for (const timer of list) timer.left -= step;
        }
        for (const rock of hazards.falling) rock.elapsed += step;

        explodeDue(hazards, world, robot);
        loosenDue(hazards, world);
        fallDue(hazards, world, robot);
    } while (left > 0);
}

// Time until a timer runs out; Infinity if none is running.
function nextDue(hazards) {
    const waits = [...hazards.charges, ...hazards.pending, ...hazards.shaking].map(timer => timer.left);
    for (const rock of hazards.falling) waits.push(config.rubble.fallMs - rock.elapsed);
    return Math.max(0, Math.min(Infinity, ...waits));
}

// The cell and its neighbours, diagonals too, as far as they are on the map.
function around(world, centre) {
    const column = centre % world.columns;
    const row = Math.floor(centre / world.columns);
    const cells = [];
    for (let y = row - 1; y <= row + 1; y++) {
        for (let x = column - 1; x <= column + 1; x++) {
            if (isInside(world, x, y)) cells.push(cellIndex(world, x, y));
        }
    }
    return cells;
}

const listed = (list, index) => list.some(entry => entry.index === index);

// Rubble with open space below hangs. A gem in it holds it up, so that none is ever lost.
function hangs(world, index) {
    return world.rock[index] === ROCK.rubble && !world.gem[index] && !isSolid(world, index + world.columns);
}

function shake(hazards, world, index) {
    if (!hangs(world, index) || listed(hazards.shaking, index) || listed(hazards.falling, index)) return;
    hazards.shaking.push({ index, left: config.rubble.shakeMs });
}

// The robot passing under rubble, with nothing solid between, shakes it loose.
function passUnder(hazards, world, robot) {
    for (let above = 1; above <= config.rubble.triggerDepth && above <= robot.row; above++) {
        const index = cellIndex(world, robot.column, robot.row - above);
        if (!isSolid(world, index)) continue;
        shake(hazards, world, index);
        return;
    }
}

// Sets gas shale to go off in `delay` ms, or sooner if it already was.
function ignite(hazards, index, delay) {
    const shale = hazards.pending.find(entry => entry.index === index);
    if (shale) shale.left = Math.min(shale.left, delay);
    else hazards.pending.push({ index, left: delay });
}

// Breaks a solid cell, other than with the drill.
function shatter(hazards, world, robot, index, blast = false) {
    const material = materialAt(world, index);
    breakCell(world, index);
    hazards.shaking = hazards.shaking.filter(rock => rock.index !== index);
    hazards.falling = hazards.falling.filter(rock => rock.index !== index);
    robot.events.push({ type: "broke", index, material, blast }, { type: "opened", index });
}

// One at a time: shale due at the same moment is then still listed, and isn't set off twice.
function explodeDue(hazards, world, robot) {
    for (const [list, cause] of [[hazards.charges, "charge"], [hazards.pending, "gas"]]) {
        let due;
        while ((due = list.findIndex(timer => timer.left <= 0)) >= 0) {
            const [{ index }] = list.splice(due, 1);
            explode(hazards, world, robot, index, cause);
        }
    }
}

// A charge breaks all but obsidian, a gas blast only soft rock and sand. Neither touches the floor or
// a gem cell. Other shale in range goes off a little later.
function explode(hazards, world, robot, centre, cause) {
    const cells = around(world, centre);
    robot.events.push({ type: "exploded", index: centre, cells, cause });
    for (const index of cells) {
        if (!isSolid(world, index) || world.rock[index] === FLOOR || world.gem[index]) continue;
        if (world.rock[index] === ROCK.gas) {
            if (cause === "gas" && index === centre) shatter(hazards, world, robot, index, true);
            else ignite(hazards, index, config.chainDelayMs);
            continue;
        }
        const breaks = cause === "charge"
            ? world.rock[index] !== ROCK.obsidian
            : world.fluid[index] === SAND || rockAt(world, index).soft;
        if (breaks) shatter(hazards, world, robot, index, true);
    }
    if (occupiedCells(robot, world).some(index => cells.includes(index))) {
        hurt(robot, world, config.blastDamage[cause], cause);
    }
}

// Rubble done shaking starts to fall, unless something has slid under it meanwhile.
function loosenDue(hazards, world) {
    const due = hazards.shaking.filter(rock => rock.left <= 0);
    hazards.shaking = hazards.shaking.filter(rock => rock.left > 0);
    for (const { index } of due) {
        if (hangs(world, index)) hazards.falling.push({ index, elapsed: 0 });
    }
}

// Lowest first, so that one rock right above another follows it down.
function fallDue(hazards, world, robot) {
    const due = hazards.falling.filter(rock => rock.elapsed >= config.rubble.fallMs);
    for (const rock of due.sort((a, b) => b.index - a.index)) fall(hazards, world, robot, rock);
}

// Moves falling rubble down a cell, onto the robot, or leaves it where it has landed.
function fall(hazards, world, robot, rock) {
    const from = rock.index;
    const to = from + world.columns;
    if (occupiedCells(robot, world).includes(to)) {
        shatter(hazards, world, robot, from);
        hurt(robot, world, config.rubble.damage, "rubble");
        return;
    }
    if (!isSolid(world, to)) {
        world.rock[to] = ROCK.rubble;
        world.rock[from] = EMPTY;
        if (world.fluid[to] === WATER) {   // the water changes places with the rock
            world.fluid[from] = WATER;
            world.fluid[to] = 0;
        }
        robot.events.push({ type: "opened", index: from });
        rock.index = to;
        rock.elapsed -= config.rubble.fallMs;
        // A neighbour has left: rubble that was resting on it now hangs, and comes loose too.
        for (const index of around(world, from)) shake(hazards, world, index);
    }
    const below = rock.index + world.columns;
    if (!isSolid(world, below)) return;
    // On top of another falling rock it waits; on anything else it has landed.
    if (listed(hazards.falling, below)) rock.elapsed = Math.min(rock.elapsed, 0);
    else hazards.falling = hazards.falling.filter(other => other !== rock);
}
