// The robot: what it is, how it moves, what it can do. It moves freely, as a box among the cells of
// the world, while drilling, gems and dangers go by cells.
import { config } from "./config.js";
import {
    FLOOR, LADDER, PLATEAU, ROCK, SAND, WATER, build, cellIndex, hitCell, isBase, isBuilt, isInside, isSolid,
    materialAt
} from "./world.js";
import { FINDS } from "./finds.js";

const steps = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const sideways = direction => direction === "left" || direction === "right";
const upright = direction => direction === "up" || direction === "down";

const tiny = 1e-6;         // boxes that only touch don't overlap
const longestStep = 8;     // ms of movement worked out at a time

const home = () => Math.floor((config.baseFirstColumn + config.baseLastColumn) / 2);

export function createRobot() {
    const robot = {
        x: 0,              // centre of its body, in cells: 3.5 is the middle of column 3
        y: 0,
        vx: 0,             // cells per second
        vy: 0,
        column: 0,         // the cell its centre is in
        row: 0,
        facing: "right",
        held: [],          // arrow keys currently down, latest last
        grip: false,       // Q is held: it climbs, and never drills
        spring: false,     // D is held
        standing: true,    // on something solid
        clinging: false,   // holding on to a wall
        climbing: false,   // on a ladder
        jetting: false,    // flying on its jetpack
        jetMs: 0,          // thrust left
        gripMs: 0,         // grip left
        jetSpent: false,   // run down to nothing, each is out of use until back at the base
        gripSpent: false,
        buriedMs: 0,       // time left stuck under loose earth
        jumping: false,    // on the way up of a jump,
        leaping: false,    // out of water, which Up does as well as D
        jumpMs: 0,         // time a press of D is still remembered,
        edgeMs: 0,         // and time left to jump after losing its footing
        ledge: 0,          // -1 or 1: climbing over the top of a wall on that side,
        ledgeMs: 0,        // for this long
        peak: 0,           // highest point since it last stood on, or held, something
        dig: null,         // { index, material, elapsed, blocked } while drilling
        cells: [],         // the cells it took up after its last move
        atBase: true,
        hull: config.upgrades.hull[0],
        lives: config.lives,
        cargo: [],         // gem ids on board
        money: 0,
        flashMs: 0,        // while above 0, the cargo counter flashes: a gem was refused
        upgrades: { motors: 0, drill: 0, cargo: 0, hull: 0, shocks: 0, jump: 0, claws: 0, jetpack: 0, lamp: 0, shield: 0 },
        items: { kit: 0, charge: 0, ladder: 0, plateau: 0 },
        waterMs: 0,        // time spent in water since a gem was last washed away
        heat: 0,           // fraction of a hull point burnt but not yet taken
        record: 0,         // deepest row reached
        zones: 1,          // how many of config.zones have been entered
        found: [],         // curio ids picked up
        met: [],           // ids of the people talked to
        events: []         // what just happened, for main.js to hand on and then clear:
                           //   { type: "hit" | "broke", index, material }
                           //   { type: "opened", index }            something left this cell
                           //   { type: "blocked", index }           obsidian, drill too weak
                           //   { type: "landed", index, cells }
                           //   { type: "hurt", index, amount, cause: "fall"|"rubble"|"earth"|"gas"|"charge"|"heat" }
                           //   { type: "buried" }                   under loose earth
                           //   { type: "wrecked" }, { type: "rescued", fee, wrecked }, { type: "gameover" }
                           //   { type: "charge", index }            a charge was put down
                           //   { type: "base" }                     arrived at the base
                           //   { type: "washed", index, gem }
                           //   { type: "zone", name, bonus }
                           //   { type: "found", index, id }         a curio, paid for
    };
    place(robot, home(), 0);
    robot.standing = true;
    return robot;
}

// Puts the robot at rest in a cell, on its floor.
export function place(robot, column, row) {
    Object.assign(robot, {
        column, row, x: column + 0.5, y: row + 1 - config.body.feet, vx: 0, vy: 0,
        standing: false, clinging: false, climbing: false, jetting: false, buriedMs: 0, jumping: false, jumpMs: 0, edgeMs: 0, ledgeMs: 0, dig: null
    });
    robot.peak = robot.y;
}

// The robot's current abilities, from its upgrade levels.
export function stats(robot) {
    const levels = robot.upgrades;
    const values = config.upgrades;
    const [near, far] = values.lamp[levels.lamp];
    return {
        moveMs: values.motors[levels.motors],
        hitMs: values.drill[levels.drill],
        cargoSize: values.cargo[levels.cargo],
        maxHull: values.hull[levels.hull],
        safeFall: values.shocks[levels.shocks],
        jumpHeight: values.jump[levels.jump],
        gripTime: values.claws[levels.claws],
        jetTime: values.jetpack[levels.jetpack],
        burnPerSecond: values.shield[levels.shield],
        near,
        far
    };
}

export function press(robot, direction) {
    release(robot, direction);
    robot.held.push(direction);
    struggle(robot);
}

export function pressJump(robot) {
    robot.spring = true;
    robot.jumpMs = config.physics.bufferMs;
    struggle(robot);
}

// Under loose earth, every key pressed gets it out a little sooner.
function struggle(robot) {
    robot.buriedMs = Math.max(0, robot.buriedMs - config.loose.struggleMs);
}

export function bury(robot) {
    robot.buriedMs = config.loose.buryMs;
    robot.events.push({ type: "buried" });
}

export function releaseJump(robot) {
    robot.spring = false;
}

export function release(robot, direction) {
    robot.held = robot.held.filter(other => other !== direction);
}

export function releaseAll(robot) {
    robot.held = [];
    robot.jumpMs = 0;
    robot.spring = false;
    robot.grip = false;
}

export function update(robot, world, ms) {
    robot.flashMs = Math.max(0, robot.flashMs - ms);
    wash(robot, world, ms);
    burn(robot, world, ms);

    const count = Math.ceil(ms / longestStep);
    for (let i = 0; i < count; i++) step(robot, world, ms / count);

    // Sand can flow into the cells it has left.
    const cells = occupiedCells(robot, world);
    for (const index of robot.cells) {
        if (!cells.includes(index)) robot.events.push({ type: "opened", index });
    }
    robot.cells = cells;
    for (const index of cells) {
        if (world.find[index] && !isSolid(world, index)) takeFind(robot, world, index);
    }
}

// A curio pays on the spot.
export function takeFind(robot, world, index) {
    const id = world.find[index];
    if (!id) return;
    world.find[index] = 0;
    robot.found.push(id);
    robot.money += FINDS[id - 1].value;
    robot.events.push({ type: "found", index, id });
}

// Rock and sand, the sides and the bottom of the map. Above it is open sky.
function blocks(world, column, row) {
    if (row < 0) return column < 0 || column >= world.columns;
    return !isInside(world, column, row) || isSolid(world, cellIndex(world, column, row));
}

const isWet = (world, column, row) => isInside(world, column, row)
    && world.fluid[cellIndex(world, column, row)] === WATER;

// First and last column, or row, that the robot's box is in.
function columnsOf(robot) {
    const { half } = config.body;
    return [Math.floor(robot.x - half + tiny), Math.floor(robot.x + half - tiny)];
}

function rowsOf(robot) {
    const { head, feet } = config.body;
    return [Math.floor(robot.y - head + tiny), Math.floor(robot.y + feet - tiny)];
}

// Something solid in a row, anywhere across the robot's width.
function rowBlocks(robot, world, row) {
    const [first, last] = columnsOf(robot);
    for (let column = first; column <= last; column++) {
        if (blocks(world, column, row)) return true;
    }
    return false;
}

function columnBlocks(robot, world, column) {
    const [first, last] = rowsOf(robot);
    for (let row = first; row <= last; row++) {
        if (blocks(world, column, row)) return true;
    }
    return false;
}

// The room between the robot and the edge of its column, on its left (-1) or right (1).
const roomBeside = (robot, side) => (side < 0 ? robot.x - robot.column : robot.column + 1 - robot.x) - config.body.half;

// Whether there is a wall that close on one side, level with the robot's centre.
export function touches(robot, world, side, reach = config.physics.reach) {
    return roomBeside(robot, side) <= reach && blocks(world, robot.column + side, Math.floor(robot.y));
}

// The base, and any plateau, is a platform over whatever is below: `row` is the one under it.
// Holding Down goes through.
function onPlatform(robot, world, row) {
    if (robot.held.includes("down")) return false;
    const [first, last] = columnsOf(robot);
    return [first, last].some(column => row === 1 && isBase(column, 0) || isBuilt(world, column, row - 1, PLATEAU));
}

function isStanding(robot, world) {
    const bottom = robot.y + config.body.feet;
    const row = Math.round(bottom);
    if (robot.vy < 0 || Math.abs(bottom - row) > tiny) return false;
    return rowBlocks(robot, world, row) || onPlatform(robot, world, row);
}

const latest = (robot, kind) => robot.held.filter(kind).at(-1);

// One short step: what holds the robot, what it drills, then how it moves.
function step(robot, world, ms) {
    const { physics } = config;
    const { moveMs, safeFall, jumpHeight, gripTime, jetTime } = stats(robot);
    const buried = robot.buriedMs > 0;
    robot.buriedMs = Math.max(0, robot.buriedMs - ms);
    const grip = robot.grip && gripTime > 0 && !buried;
    const wet = isWet(world, robot.column, Math.floor(robot.y));
    const sideKey = buried ? undefined : latest(robot, sideways);
    const wallKey = buried ? undefined : wet && robot.spring ? "up" : latest(robot, upright);   // in water D swims up too
    const side = sideKey ? steps[sideKey][0] : 0;

    const standing = isStanding(robot, world);
    if (standing && !robot.standing && land(robot, world, wet)) return;
    robot.standing = standing;
    if (!standing) robot.peak = Math.min(robot.peak, robot.y);

    // A ladder holds by itself, so that it can drill from there, and catches a fall of any length.
    // It doesn't hold on the way up of a jump.
    robot.climbing = !wet && isBuilt(world, robot.column, Math.floor(robot.y), LADDER)
        && (robot.climbing || robot.vy >= 0);

    // Q holds on to a wall, but not on the way up of a jump, nor once a fall has got too long. An
    // arrow away from the wall lets go. With Up it also leaves the ground.
    if (standing) robot.gripMs = robot.gripSpent ? 0 : gripTime;
    const walls = [-1, 1].filter(way => touches(robot, world, way, physics.gripReach));
    const wasClinging = robot.clinging;
    robot.clinging = !robot.climbing && grip && robot.gripMs > 0 && (!standing || wallKey === "up") && !wet && walls.length > 0 && (!side || walls.includes(side))
        && (wasClinging || robot.vy >= 0) && robot.y - robot.peak <= safeFall;

    if (robot.clinging) {
        robot.gripMs = Math.max(0, robot.gripMs - ms);
        if (!robot.gripMs) spend(robot, "gripSpent", "claws");
    }

    const supported = standing || wet || robot.clinging || robot.climbing;
    if (supported) {
        robot.peak = robot.y;
        robot.jumping = false;
    }
    robot.edgeMs = standing || robot.clinging || robot.climbing ? physics.coyoteMs : Math.max(0, robot.edgeMs - ms);

    const onIce = standing && rockBelow(robot, world) === ROCK.ice;
    const sliding = onIce && Math.abs(robot.vx) > 1;
    const digging = supported && !grip && !buried ? work(robot, world, ms, sliding, wet) : null;
    if (!digging) robot.dig = null;

    const speed = 1000 / moveMs;
    const jumpSpeed = Math.sqrt(2 * physics.gravity * jumpHeight);
    if (wet || buried) robot.jumpMs = 0;
    if (robot.jumpMs > 0 && robot.edgeMs > 0) {   // from the ground, or from a gripped wall
        robot.clinging = false;
        robot.climbing = false;
        robot.vy = -jumpSpeed;
        robot.jumping = true;
        robot.leaping = false;
        robot.jumpMs = 0;
        robot.edgeMs = 0;
        robot.peak = robot.y;
        robot.standing = false;
    }
    // Pressed again in the air, D fires the jetpack for as long as it is held and has thrust left.
    if (standing) robot.jetMs = robot.jetSpent ? 0 : jetTime;
    if (robot.jumpMs > 0 && robot.edgeMs <= 0) robot.jetting = true;
    if (supported || !robot.spring || robot.jetMs <= 0) robot.jetting = false;
    if (robot.jetting) {
        robot.jumping = false;
        robot.jetMs = Math.max(0, robot.jetMs - ms);
        robot.peak = robot.y;   // any thrust ends the fall: height counts afresh from here
        if (!robot.jetMs) spend(robot, "jetSpent", "jetpack");
    }

    robot.jumpMs = Math.max(0, robot.jumpMs - ms);
    robot.ledgeMs = Math.max(0, robot.ledgeMs - ms);

    move(robot, world, ms / 1000, { wet, side, wallKey, digging, speed, onIce, sliding });
    robot.column = Math.floor(robot.x);
    robot.row = Math.max(0, Math.floor(robot.y));

    // Climbing past the top of a wall ends on it.
    if (robot.clinging && wallKey === "up") {
        const over = walls.find(way => !blocks(world, robot.column + way, Math.floor(robot.y)));
        if (over && !walls.some(way => touches(robot, world, way, physics.gripReach))) {
            robot.clinging = false;
            robot.ledge = over;
            robot.ledgeMs = 300;
            robot.vy = -physics.climbSpeed;
        }
    }

    // Water breaks a fall. Swimming up out of it ends in a leap.
    const nowWet = isWet(world, robot.column, Math.floor(robot.y));
    if (nowWet && !wet) {
        robot.vy *= physics.splash;
        robot.peak = robot.y;
    } else if (wet && !nowWet && robot.vy < 0 && wallKey === "up") {
        robot.vy = -jumpSpeed;
        robot.jumping = true;
        robot.leaping = true;
    }

    const atBase = isBase(robot.column, robot.row);
    if (atBase && !robot.atBase) {
        sell(robot);
        robot.events.push({ type: "base" });
    }
    robot.atBase = atBase;
    if (atBase) refill(robot);
    goDeeper(robot);
}

// Drills whatever the latest arrow key pushes against. Returns its direction, or null.
function work(robot, world, ms, sliding, wet) {
    const row = Math.floor(robot.y);
    const { half, head, feet } = config.body;
    const { reach } = config.physics;
    const { column, x, y } = robot;
    // Room left before touching the next cell. Standing, the head is just short of the ceiling.
    const gaps = {
        up: y - head - row - (feet - head), down: row + 1 - y - feet,
        left: x - half - column, right: column + 1 - x - half
    };
    // In water, going up or down comes before drilling sideways.
    const keys = [...robot.held].reverse();
    if (wet) keys.sort((a, b) => upright(b) - upright(a));
    if (wet && robot.spring && !blocks(world, column, row - 1)) return null;

    for (const direction of keys) {
        const toColumn = column + steps[direction][0];
        const toRow = row + steps[direction][1];
        if (gaps[direction] > reach || !blocks(world, toColumn, toRow)) {
            // Open that way: it is going there, not drilling. On the ground, Up then does nothing.
            if (direction === "up" && !wet) continue;
            return null;
        }
        robot.facing = direction;
        if (!isInside(world, toColumn, toRow)) continue;
        if (direction === "down" && sliding) continue;
        const index = cellIndex(world, toColumn, toRow);
        if (world.rock[index] === FLOOR) continue;
        if (!mayDrill(robot, world, index)) return direction;
        if (drill(robot, world, index, ms)) {
            collect(robot, world, index);
            robot.dig = null;
        }
        return direction;
    }
    return null;
}

function rockBelow(robot, world) {
    const row = Math.floor(robot.y) + 1;
    return isInside(world, robot.column, row) ? world.rock[cellIndex(world, robot.column, row)] : FLOOR;
}

const approach = (value, target, most) => value + Math.min(Math.max(target - value, -most), most);

// Works out the speeds, then moves sideways and up or down. `time` is in seconds.
function move(robot, world, time, { wet, side, wallKey, digging, speed, onIce, sliding }) {
    const { physics } = config;
    const accel = speed / (physics.accelMs / 1000);
    const { vx, vy } = robot;

    if (side && !digging) robot.facing = side < 0 ? "left" : "right";
    const over = robot.ledgeMs > 0 ? robot.ledge : 0;
    const wanted = digging === "up" ? 0 : (side || over) * speed;

    if (robot.clinging) {
        // Pulled against the wall, the nearest one unless an arrow says which.
        const near = [-1, 1].filter(way => touches(robot, world, way, physics.gripReach))
            .sort((a, b) => roomBeside(robot, a) - roomBeside(robot, b));
        const wall = side || near[0];
        robot.x += wall * Math.min(Math.max(roomBeside(robot, wall), 0), physics.wallSpeed * time);
        const way = wallKey ? steps[wallKey][1] : 0;
        robot.vx = 0;
        robot.vy = way * physics.wallSpeed;
        if (way) robot.facing = wallKey;
        moveUpright(robot, world, robot.vy * time, time);
        return;
    }

    if (wallKey === "down" && robot.standing && !sliding && (digging === "down" || !side)) {
        // Lined up with the hole being drilled, or with the one it stands on the edge of.
        const gap = robot.column + 0.5 - robot.x;
        robot.vx = 0;
        moveSideways(robot, world, Math.min(Math.max(gap, -speed * time), speed * time), time);
    } else if (robot.climbing && wallKey && !side) {
        // Lined up with the ladder.
        const gap = robot.column + 0.5 - robot.x;
        robot.vx = 0;
        moveSideways(robot, world, Math.min(Math.max(gap, -speed * time), speed * time), time);
    } else {
        if (wet) robot.vx = approach(vx, wanted / config.waterSlowdown, accel * time);
        else if (!onIce) robot.vx = approach(vx, wanted, accel * time * (robot.standing || robot.climbing ? 1 : physics.airControl));
        else if (wanted) robot.vx = approach(vx, wanted, accel * time * physics.iceGrip);
        moveSideways(robot, world, (vx + robot.vx) / 2 * time, time);
    }

    if (robot.climbing) {
        climb(robot, world, time, wallKey, side);
        return;
    }

    if (robot.standing) robot.vy = 0;
    else if (wet) {
        const way = wallKey ? steps[wallKey][1] : 0;
        robot.vy = approach(robot.vy, way * speed / config.waterSlowdown, accel * time);
    } else if (robot.jetting) {
        robot.vy = approach(robot.vy, -physics.jetSpeed, physics.jetAccel * time);
    } else {
        const cut = robot.jumping && robot.vy < 0 && !robot.spring && !(robot.leaping && robot.held.includes("up")) ? physics.cutJump : 1;
        const gravity = robot.vy < 0 ? physics.gravity * cut : physics.fallGravity;
        robot.vy = Math.min(robot.vy + gravity * time, physics.maxFall);
    }
    // In water it can push off the bottom it stands on.
    if (wet && robot.standing && wallKey === "up") robot.vy = -speed / config.waterSlowdown;
    moveUpright(robot, world, (robot.standing || wet ? robot.vy : (vy + robot.vy) / 2) * time, time);
}

// Up and down a ladder. It stops level with the top rung, unless that is under a ceiling.
function climb(robot, world, time, wallKey, side) {
    const { climbSpeed } = config.physics;
    const way = wallKey ? steps[wallKey][1] : 0;
    const column = Math.floor(robot.x);
    const row = Math.floor(robot.y);
    const open = !isBuilt(world, column, row - 1, LADDER) && !blocks(world, column, row - 1);
    const top = open ? row + 1 - config.body.feet : -Infinity;
    const distance = robot.y < top - tiny
        ? Math.min(climbSpeed * time, top - robot.y)   // a jump can end above it
        : Math.max(way * climbSpeed * time, top - robot.y);
    robot.vy = way * climbSpeed;
    if (way && !side) robot.facing = wallKey;
    moveUpright(robot, world, distance, time);
}

function moveSideways(robot, world, distance, time) {
    if (!distance) return;
    const { half, head, feet } = config.body;
    const way = Math.sign(distance);
    const column = Math.floor(robot.x + distance + way * (half - tiny));
    if (!columnBlocks(robot, world, column)) {
        robot.x += distance;
        return;
    }
    const to = robot.x + distance;
    robot.x = way > 0 ? column - half : column + 1 + half;

    // Only a corner is in the way, and there is room level with its centre: guided over or under it.
    const row = Math.floor(robot.y);
    if (blocks(world, column, row)) {
        robot.vx = 0;
        return;
    }
    const most = config.physics.nudge * time;
    if (blocks(world, column, row + 1) && robot.y + feet > row + 1) {
        robot.y = Math.max(row + 1 - feet, robot.y - most);
        robot.vy = Math.min(robot.vy, 0);
    } else {
        robot.y = Math.min(row + head, robot.y + most);
        robot.vy = Math.max(robot.vy, 0);
    }
    if (!columnBlocks(robot, world, column)) robot.x = to;
}

function moveUpright(robot, world, distance, time) {
    if (!distance) return;
    const { half, head, feet } = config.body;
    if (distance > 0) {
        const row = Math.floor(robot.y + distance + feet - tiny);
        const lands = robot.y + feet <= row + tiny && onPlatform(robot, world, row);
        if (!lands && !rowBlocks(robot, world, row)) {
            robot.y += distance;
            return;
        }
        robot.y = row - feet;
        robot.vy = 0;
        return;
    }
    const row = Math.floor(robot.y + distance - head + tiny);
    if (!rowBlocks(robot, world, row)) {
        robot.y += distance;
        return;
    }
    robot.y = row + 1 + head;
    if (blocks(world, robot.column, row)) {
        robot.vy = 0;
        robot.jumping = false;
        return;
    }
    // A corner again: guided into the gap above.
    const most = config.physics.nudge * time;
    const to = Math.min(Math.max(robot.x, robot.column + half), robot.column + 1 - half);
    robot.x = approach(robot.x, to, most);
}

function spend(robot, flag, tool) {
    if (robot[flag]) return;
    robot[flag] = true;
    robot.events.push({ type: "spent", tool });
}

// The base puts both back in working order.
function refill(robot) {
    const { jetTime, gripTime } = stats(robot);
    Object.assign(robot, { jetSpent: false, gripSpent: false, jetMs: jetTime, gripMs: gripTime });
}

// The end of a fall. True if it wrecked the robot, which is then somewhere else.
function land(robot, world, wet) {
    const cells = Math.floor(robot.y - robot.peak + 0.02);
    robot.peak = robot.y;
    if (wet || cells < 1) return false;
    robot.events.push({ type: "landed", index: cellIndex(world, robot.column, robot.row), cells });
    // A plateau cushions any fall.
    if (columnsOf(robot).some(column => isBuilt(world, column, robot.row, PLATEAU))) return false;
    const over = cells - stats(robot).safeFall;
    if (over <= 0) return false;
    return hurt(robot, world, config.fallDamage.first + config.fallDamage.perCell * (over - 1), "fall");
}

function mayDrill(robot, world, index) {
    if (world.rock[index] === ROCK.obsidian && robot.upgrades.drill < config.obsidianDrillLevel) {
        if (!robot.dig?.blocked || robot.dig.index !== index) robot.events.push({ type: "blocked", index });
        robot.dig = { index, blocked: true };
        return false;
    }
    // With no room left, nor any mineral to throw out, gem cells are not drilled: no gem is ever lost.
    const gem = world.gem[index];
    if (gem && !isMineral(gem) && robot.cargo.length >= stats(robot).cargoSize && !robot.cargo.some(isMineral)) {
        robot.flashMs = config.flashMs;
        robot.dig = null;
        return false;
    }
    return true;
}

// Drills a cell for `ms`; true once it breaks. Partial progress towards the next hit is lost when the
// drill moves away; hits already made stay with the cell.
function drill(robot, world, index, ms) {
    // Sand that slid into the cell is a new thing to drill.
    const material = materialAt(world, index);
    if (robot.dig?.index !== index || robot.dig.material !== material) robot.dig = { index, material, elapsed: 0 };
    robot.dig.elapsed += ms;

    const { hitMs } = stats(robot);
    while (robot.dig.elapsed >= hitMs - tiny) {
        robot.dig.elapsed -= hitMs;
        const broke = hitCell(world, index);
        robot.events.push({ type: broke ? "broke" : "hit", index, material });
        if (broke) {
            robot.events.push({ type: "opened", index });
            return true;
        }
    }
    return false;
}

const worth = gem => config.gems[gem - 1].value;
const isMineral = gem => config.gems[gem - 1].mineral === true;

// Takes what was in a cell. A full hold makes room by throwing out its cheapest mineral, if the find
// is a gem or worth more; otherwise the find, a mineral, is lost.
function collect(robot, world, index) {
    takeFind(robot, world, index);
    const gem = world.gem[index];
    if (!gem) return;
    world.gem[index] = 0;
    if (robot.cargo.length >= stats(robot).cargoSize) {
        robot.flashMs = config.flashMs;
        const minerals = robot.cargo.filter(isMineral).sort((a, b) => worth(a) - worth(b));
        if (!minerals.length || isMineral(gem) && worth(gem) <= worth(minerals[0])) return;
        robot.cargo.splice(robot.cargo.indexOf(minerals[0]), 1);
    }
    robot.cargo.push(gem);
}

function goDeeper(robot) {
    robot.record = Math.max(robot.record, robot.row);
    while (robot.zones < config.zones.length && robot.row >= config.zones[robot.zones].fromRow) {
        const { name, bonus } = config.zones[robot.zones++];
        robot.money += bonus;
        robot.events.push({ type: "zone", name, bonus });
    }
}

// Water washes the least valuable gem off the robot every config.washMs spent in it.
function wash(robot, world, ms) {
    if (!isWet(world, robot.column, robot.row)) return;
    robot.waterMs += ms;
    while (robot.waterMs >= config.washMs) {
        robot.waterMs -= config.washMs;
        if (!robot.cargo.length) continue;
        const cheapest = robot.cargo.reduce((low, gem) => worth(gem) < worth(low) ? gem : low);
        robot.cargo.splice(robot.cargo.indexOf(cheapest), 1);
        robot.events.push({ type: "washed", index: cellIndex(world, robot.column, robot.row), gem: cheapest });
    }
}

// Hot rock burns whatever touches it.
function burn(robot, world, ms) {
    if (!cellsAround(robot, world, config.physics.reach).some(index => world.rock[index] === ROCK.hot)) return;
    robot.heat += stats(robot).burnPerSecond * ms / 1000;
    const points = Math.floor(robot.heat);
    robot.heat -= points;
    hurt(robot, world, points, "heat");
}

// Takes hull points. A wrecked robot loses a life and is rescued; true if that happened.
export function hurt(robot, world, amount, cause) {
    if (amount <= 0) return false;
    robot.hull -= amount;
    robot.events.push({ type: "hurt", index: cellIndex(world, robot.column, robot.row), amount, cause });
    if (robot.hull > 0) return false;

    robot.lives--;
    robot.events.push({ type: "wrecked" });
    rescue(robot, world, true);
    if (robot.lives <= 0) {
        if (config.permadeath) robot.events.push({ type: "gameover" });
        else robot.lives = config.lives;   // while debugging, lives refill
    }
    return true;
}

// Back to the base, for a fee. The cargo is lost.
export function rescue(robot, world, wrecked = false) {
    const fee = Math.min(robot.money, config.rescueFee + robot.row);
    robot.money -= fee;
    robot.cargo = [];
    place(robot, home(), 0);
    robot.heat = 0;
    robot.atBase = true;
    releaseAll(robot);
    if (wrecked) robot.hull = config.wreckedHull;
    robot.events.push({ type: "rescued", fee, wrecked }, { type: "base" });
}

export function sell(robot) {
    for (const gem of robot.cargo) robot.money += config.gems[gem - 1].value;
    robot.cargo = [];
}

// A repair kit, used wherever the robot is.
export function useKit(robot) {
    const { maxHull } = stats(robot);
    if (!robot.items.kit || robot.hull >= maxHull) return false;
    robot.items.kit--;
    robot.hull = Math.min(maxHull, robot.hull + config.items.kit.repair);
    return true;
}

// Puts a charge down in the robot's cell; hazards.js lights it.
export function placeCharge(robot, world) {
    if (!robot.items.charge) return false;
    robot.items.charge--;
    robot.events.push({ type: "charge", index: cellIndex(world, robot.column, robot.row) });
    return true;
}

// Lays a ladder, or a plateau, from the robot's cell. Nothing is used up where one is laid already.
export function placeLadder(robot, world) {
    return lay(robot, world, "ladder", LADDER);
}

export function placePlateau(robot, world) {
    return lay(robot, world, "plateau", PLATEAU);
}

function lay(robot, world, item, kind) {
    if (!robot.items[item] || !build(world, robot.column, robot.row, kind, config.items[item].length)) return false;
    robot.items[item]--;
    return true;
}

// The cells within `margin` of the robot's box, inside the map.
function cellsAround(robot, world, margin) {
    const { half, head, feet } = config.body;
    const cells = [];
    for (let row = Math.floor(robot.y - head - margin + tiny); row <= Math.floor(robot.y + feet + margin - tiny); row++) {
        for (let column = Math.floor(robot.x - half - margin + tiny); column <= Math.floor(robot.x + half + margin - tiny); column++) {
            if (isInside(world, column, row)) cells.push(cellIndex(world, column, row));
        }
    }
    return cells;
}

// The cells the robot takes up, one to four of them.
export function occupiedCells(robot, world) {
    return cellsAround(robot, world, 0);
}

// Where to draw the robot, in cells: whole numbers when it is centred in one.
export function position(robot) {
    return { column: robot.x - 0.5, row: robot.y - 0.5 };
}
