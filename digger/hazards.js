// What moves or blows up on its own: rubble, loose earth and boulders, fractured rock that shakes and
// comes down in slabs, exploding gas shale and charges, water that soaks earth or boils on hot rock.
// main.js hands every event of the robot to notice(), then calls updateHazards() each frame; the
// renderer reads the lists.
import { config } from "./config.js";
import {
    EMPTY, FLOOR, OIL, PLAIN, PLATEAU, ROCK, WATER, breakCell, cellIndex, isGranular, isInside, isLiquid, isSolid, materialAt, rockAt
} from "./world.js";
import { bury, hurt, occupiedCells, stats } from "./robot.js";

const falls = rock => rock === ROCK.rubble || rock === ROCK.loose || rock === ROCK.crumbly || rock === ROCK.boulder
    || rock === ROCK.icicle;
const soaks = rock => rock === ROCK.soil || rock === ROCK.clay || rock === ROCK.packed;

// How long a falling rock takes to cover a cell: rolling is slow enough to drive away from.
export const cellMs = rock => rock.way ? config.boulder.rollMs : config.rubble.fallMs;

export function createHazards() {
    return {
        charges: [],            // { index, left }     ms before it goes off
        shaking: [],            // { index, left, group }             about to fall
        falling: [],            // { index, elapsed, group, way }     it stays in world.rock at `index`;
        pending: [],            // { index, left, cause }  gas shale, or oil, about to go off    way: -1, 1 rolling
        steaming: [],           // { index, left }     water about to boil
        trembling: new Map(),   // fractured cells just shaken: index to ms left
        soakMs: 0,
        boilMs: 0
    };
}

export function notice(hazards, world, event, robot) {
    const { tremor } = config;
    if (event.type === "charge") {
        hazards.charges.push({ index: event.index, left: config.items.charge.fuseMs });
    } else if (event.type === "hit") {
        shudder(hazards, world, robot, event.index, reachOf(event.material), tremor.hit * (event.blows ?? 1));
    } else if (event.type === "broke") {
        // Shale broken by its own blast has already gone off.
        if (event.material === "gas" && !event.blast) ignite(hazards, event.index, 0);
        if (!event.blast) shudder(hazards, world, robot, event.index, reachOf(event.material), tremor.broke);
        for (const index of around(world, event.index)) shake(hazards, world, index);
    } else if (event.type === "exploded") {
        shudder(hazards, world, robot, event.index, tremor.blastReach, tremor.blast);
    } else if (event.type === "slam") {
        shudder(hazards, world, robot, event.index, tremor.slamReach, tremor.slam);
    }
}

// Cracks right through the plain rock of those cells, and what is left without support comes down.
export function quake(hazards, world, cells) {
    for (const index of cells) {
        if (!PLAIN.has(world.rock[index])) continue;
        world.crack[index] = config.tremor.breaks;
        hazards.trembling.set(index, config.tremor.showMs);
    }
    for (const index of cells) shake(hazards, world, index);
}

// Hard rock rings further.
function reachOf(material) {
    const hits = config.rocks.find(rock => rock.key === material)?.hits ?? 1;
    return hits >= 4 ? config.tremor.reach + 1 : config.tremor.reach;
}

export function updateHazards(hazards, world, ms, robot) {
    // The drill may have broken a shaking or falling rock since last time.
    const stillThere = ({ index }) => falls(world.rock[index]) || world.rock[index] === ROCK.thinice
        || isFractured(world, index);
    hazards.shaking = hazards.shaking.filter(stillThere);
    hazards.falling = hazards.falling.filter(stillThere);
    for (const [index, left] of hazards.trembling) {
        if (left > ms) hazards.trembling.set(index, left - ms);
        else hazards.trembling.delete(index);
    }
    passUnder(hazards, world, robot);
    soak(hazards, world, ms, robot);
    boil(hazards, world, ms, robot);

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
        loosenDue(hazards, world, robot);
        fallDue(hazards, world, robot);
    } while (left > 0);
}

// Time until a timer runs out; Infinity if none is running.
function nextDue(hazards) {
    const waits = [...hazards.charges, ...hazards.pending, ...hazards.shaking].map(timer => timer.left);
    for (const rock of hazards.falling) waits.push(cellMs(rock) - rock.elapsed);
    return Math.max(0, Math.min(Infinity, ...waits));
}

// The cells up to `reach` away, diagonals too, as far as they are on the map.
function around(world, centre, reach = 1) {
    const column = centre % world.columns;
    const row = Math.floor(centre / world.columns);
    const cells = [];
    for (let y = row - reach; y <= row + reach; y++) {
        for (let x = column - reach; x <= column + reach; x++) {
            if (isInside(world, x, y)) cells.push(cellIndex(world, x, y));
        }
    }
    return cells;
}

const listed = (list, index) => list.some(entry => entry.index === index);
const busy = (hazards, index) => listed(hazards.shaking, index) || listed(hazards.falling, index);

function isFractured(world, index) {
    return world.crack[index] > 0 && world.rock[index] !== EMPTY && world.rock[index] !== FLOOR;
}

// Whether something falling can move into a cell: a plateau holds up whatever is over it.
function isFree(world, index) {
    return !isSolid(world, index) && !(world.built[index] & PLATEAU);
}

// Rubble, loose earth or a boulder with open space below hangs. A gem in it holds it up.
function hangs(world, index) {
    return falls(world.rock[index]) && !world.gem[index] && isFree(world, index + world.columns);
}

// Which way a boulder that rests on something would roll off it: -1, 1 or 0 for neither.
function rollWay(world, index) {
    if (world.rock[index] !== ROCK.boulder || world.gem[index]) return 0;
    const column = index % world.columns;
    for (const way of index % 2 ? [1, -1] : [-1, 1]) {
        if (column + way < 0 || column + way >= world.columns) continue;
        if (isFree(world, index + way) && isFree(world, index + way + world.columns)) return way;
    }
    return 0;
}

// The fractured rock joined to a cell comes loose when at least half of the columns it rests on are
// gone: the cells of those columns, or null. What is still supported stays behind.
function slabAt(world, start) {
    const cells = new Set([start]);
    for (const index of cells) {   // grows while being walked
        const column = index % world.columns;
        for (const step of [-world.columns, world.columns, column > 0 ? -1 : 0, column < world.columns - 1 ? 1 : 0]) {
            if (step && isFractured(world, index + step)) cells.add(index + step);
        }
    }
    const bottoms = [...cells].filter(index => !cells.has(index + world.columns));
    const loose = bottoms.filter(index => isFree(world, index + world.columns));
    if (!loose.length || loose.length * 2 < bottoms.length) return null;
    return loose.flatMap(bottom => {
        const run = [];
        for (let index = bottom; cells.has(index); index -= world.columns) run.push(index);
        return run;
    });
}

// Sets a block, or the slab it belongs to, to fall after a warning.
function shake(hazards, world, index) {
    if (busy(hazards, index)) return;
    if (hangs(world, index) || rollWay(world, index)) {
        const { shakeMs } = config[rockAt(world, index).key];   // rubble, loose, crumbly or boulder
        hazards.shaking.push({ index, left: shakeMs, group: { dropped: 0 } });
    } else if (isFractured(world, index) && world.crack[index] >= config.tremor.breaks) {
        const slab = slabAt(world, index);
        if (!slab || slab.some(cell => busy(hazards, cell))) return;
        const group = { slab: true, dropped: 0 };
        for (const cell of slab) hazards.shaking.push({ index: cell, left: config.slab.shakeMs, group });
    }
}

// Whether a cell is close enough to the robot to be shaken: further off, the mine stays quiet.
function isNear(world, robot, index) {
    const dx = index % world.columns - robot.column;
    const dy = Math.floor(index / world.columns) - robot.row;
    return Math.max(Math.abs(dx), Math.abs(dy)) <= config.tremor.near;
}

// A tremor widens the cracks around it, and what was on the point of breaking gives way.
function shudder(hazards, world, robot, centre, reach, stress) {
    for (const index of around(world, centre, reach)) {
        if (!isFractured(world, index) || !isNear(world, robot, index)) continue;
        world.crack[index] = Math.min(config.tremor.breaks, world.crack[index] + stress);
        hazards.trembling.set(index, config.tremor.showMs);
        if (world.crack[index] >= config.tremor.breaks) shake(hazards, world, index);
    }
}

// The robot passing under rubble, with nothing solid between, shakes it loose. Icicles feel it from
// further up, and running sets off those of the next columns too. Thin ice starts to give underfoot.
function passUnder(hazards, world, robot) {
    const { icicle, rubble, thinice } = config;
    const loud = Math.abs(robot.vx) > icicle.noisy;
    for (const dx of loud ? [-1, 0, 1] : [0]) {
        const column = robot.column + dx;
        if (column < 0 || column >= world.columns) continue;
        for (let above = 1; above <= icicle.triggerDepth && above <= robot.row; above++) {
            const index = cellIndex(world, column, robot.row - above);
            if (!isSolid(world, index)) continue;
            const pointed = world.rock[index] === ROCK.icicle;
            if (pointed || !dx && above <= rubble.triggerDepth) shake(hazards, world, index);
            break;
        }
    }
    if (!robot.standing || robot.row + 1 >= world.rows) return;
    const below = cellIndex(world, robot.column, robot.row + 1);
    if (world.rock[below] === ROCK.thinice && !busy(hazards, below)) {
        hazards.shaking.push({ index: below, left: thinice.shakeMs, group: { dropped: 0 } });
    }
}

// Earth that stays beside or under water is weakened, little by little.
function soak(hazards, world, ms, robot) {
    const { everyMs, chance } = config.soak;
    hazards.soakMs += ms;
    if (hazards.soakMs < everyMs) return;
    hazards.soakMs %= everyMs;
    for (let index = world.columns; index < world.fluid.length - world.columns; index++) {
        if (world.fluid[index] !== WATER) continue;
        for (const near of [index + world.columns, index - 1, index + 1]) {
            if (!soaks(world.rock[near]) || !world.revealed[near] || world.random() >= chance) continue;
            world.crack[near] = Math.min(config.tremor.breaks, world.crack[near] + 1);
            if (world.crack[near] >= config.tremor.breaks && isNear(world, robot, near)) shake(hazards, world, near);
        }
    }
}

// Water that the player has seen against hot rock hisses, then bursts into steam.
function boil(hazards, world, ms, robot) {
    const { everyMs, hissMs, reach, damage, lift } = config.steam;
    for (const vent of hazards.steaming) vent.left -= ms;
    const due = hazards.steaming.filter(vent => vent.left <= 0);
    hazards.steaming = hazards.steaming.filter(vent => vent.left > 0);
    for (const { index } of due) {
        if (world.fluid[index] !== WATER) continue;
        world.fluid[index] = 0;
        robot.events.push({ type: "steam", index }, { type: "opened", index });
        shudder(hazards, world, robot, index, config.tremor.reach, config.tremor.blast);
        const dx = robot.x - (index % world.columns + 0.5);
        const dy = robot.y - (Math.floor(index / world.columns) + 0.5);
        if (Math.hypot(dx, dy) > reach || hurt(robot, world, damage, "steam")) continue;
        Object.assign(robot, {
            vx: Math.sign(dx) * lift * 0.6, vy: -lift, standing: false, sliding: false, climbing: false,
            jumping: false, peak: robot.y
        });
    }

    hazards.boilMs += ms;
    if (hazards.boilMs < everyMs) return;
    hazards.boilMs %= everyMs;
    for (let index = world.columns; index < world.fluid.length - world.columns; index++) {
        const fluid = world.fluid[index];
        if (!isLiquid(fluid) || !world.revealed[index]) continue;
        if (![-world.columns, world.columns, -1, 1].some(step => world.rock[index + step] === ROCK.hot)) continue;
        if (fluid === OIL) ignite(hazards, index, config.chainDelayMs, "oil");
        else if (!listed(hazards.steaming, index)) hazards.steaming.push({ index, left: hissMs });
    }
}

// Sets gas shale, or petroleum, to go off in `delay` ms, or sooner if it already was.
function ignite(hazards, index, delay, cause = "gas") {
    const waiting = hazards.pending.find(entry => entry.index === index);
    if (waiting) waiting.left = Math.min(waiting.left, delay);
    else hazards.pending.push(cause === "gas" ? { index, left: delay } : { index, left: delay, cause });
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
            const [timer] = list.splice(due, 1);
            // Petroleum may have flowed away meanwhile.
            if (timer.cause === "oil" && world.fluid[timer.index] !== OIL) continue;
            explode(hazards, world, robot, timer.index, timer.cause ?? cause);
        }
    }
}

// A charge breaks all but obsidian, a gas blast only soft rock and sand. Neither touches the floor or
// a gem cell. Other shale in range goes off a little later.
function explode(hazards, world, robot, centre, cause) {
    const cells = around(world, centre);
    robot.events.push({ type: "exploded", index: centre, cells, cause });
    // Petroleum in the blast goes with it: its own burns up at once, and lights what is just beyond.
    for (const index of cells) {
        if (world.fluid[index] !== OIL) continue;
        if (cause !== "oil") {
            ignite(hazards, index, config.chainDelayMs, "oil");
            continue;
        }
        world.fluid[index] = 0;
        robot.events.push({ type: "opened", index });
    }
    if (cause === "oil") {
        for (const index of around(world, centre, 2)) {
            if (world.fluid[index] === OIL) ignite(hazards, index, config.chainDelayMs, "oil");
        }
    }
    for (const index of cells) {
        if (!isSolid(world, index) || world.rock[index] === FLOOR || world.gem[index]) continue;
        if (world.rock[index] === ROCK.gas) {
            if (cause === "gas" && index === centre) shatter(hazards, world, robot, index, true);
            else ignite(hazards, index, config.chainDelayMs);
            continue;
        }
        const breaks = cause === "charge"
            ? world.rock[index] !== ROCK.obsidian
            : isGranular(world.fluid[index]) || rockAt(world, index).soft;
        if (breaks) shatter(hazards, world, robot, index, true);
    }
    if (occupiedCells(robot, world).some(index => cells.includes(index))) {
        hurt(robot, world, config.blastDamage[cause], cause);
    }
}

// The cells of a group with nothing of the same group under them.
function bottomsOf(world, members) {
    const own = new Set(members.map(member => member.index));
    return members.map(member => member.index).filter(index => !own.has(index + world.columns));
}

function byGroup(entries) {
    const groups = new Map();
    for (const entry of entries) {
        if (!groups.has(entry.group)) groups.set(entry.group, []);
        groups.get(entry.group).push(entry);
    }
    return [...groups.values()];
}

// Done shaking, it starts to move, unless something has been put or has slid under it meanwhile.
function loosenDue(hazards, world, robot) {
    let due = hazards.shaking.filter(rock => rock.left <= 0);
    hazards.shaking = hazards.shaking.filter(rock => rock.left > 0);
    // Thin ice doesn't fall: it just gives.
    for (const { index } of due) {
        if (world.rock[index] === ROCK.thinice) shatter(hazards, world, robot, index);
    }
    due = due.filter(({ index }) => world.rock[index] !== EMPTY);
    for (const members of byGroup(due)) {
        const { group } = members[0];
        const down = bottomsOf(world, members).every(index => isFree(world, index + world.columns));
        const way = down || group.slab ? 0 : rollWay(world, members[0].index);
        if (!down && !way) continue;
        if (way) Object.assign(group, { way, momentum: config.boulder.roll });
        for (const { index } of members) hazards.falling.push({ index, elapsed: 0, group, way });
    }
}

// Lowest first, so that one rock right above another follows it down.
function fallDue(hazards, world, robot) {
    const due = hazards.falling.filter(rock => rock.elapsed >= cellMs(rock));
    const lowest = members => Math.max(...members.map(member => member.index));
    for (const members of byGroup(due).sort((a, b) => lowest(b) - lowest(a))) move(hazards, world, robot, members);
}

// Moves a falling block, or slab, a cell on: down, or sideways for a rolling boulder.
function move(hazards, world, robot, members) {
    const { group } = members[0];
    const offset = members[0].way || world.columns;
    const own = new Set(members.map(member => member.index));
    const ahead = members.map(member => member.index + offset).filter(index => !own.has(index));

    const occupied = occupiedCells(robot, world);
    const struck = ahead.filter(index => occupied.includes(index));
    if (struck.length) {
        crush(hazards, world, robot, members, struck);
        return;
    }
    if (ahead.every(index => isFree(world, index))) {
        for (const member of [...members].sort((a, b) => b.index - a.index)) step(world, robot, member, offset);
        if (members[0].way) {
            group.momentum--;
            group.dropped = 0;
        }
        else {
            group.dropped++;
            if (world.rock[members[0].index] === ROCK.boulder) {
                group.momentum = Math.min((group.momentum ?? 0) + 2, config.boulder.momentum);
            }
        }
        // A neighbour has left: what was resting on it now hangs, and comes loose too.
        for (const index of own) for (const near of around(world, index)) shake(hazards, world, near);
    }

    const under = bottomsOf(world, members).map(index => index + world.columns);
    if (under.every(index => isFree(world, index))) {
        for (const member of members) member.way = 0;
        return;
    }
    // On top of something else that is falling it waits.
    if (under.some(index => hazards.falling.some(other => other.index === index && other.group !== group))) {
        for (const member of members) member.elapsed = Math.min(member.elapsed, 0);
        return;
    }
    // A boulder with speed left carries on rolling, and tips off an edge.
    if (!group.slab && world.rock[members[0].index] === ROCK.boulder) {
        const { index } = members[0];
        const column = index % world.columns;
        const open = way => column + way >= 0 && column + way < world.columns && isFree(world, index + way);
        let way = rollWay(world, index);   // off an edge
        if (group.momentum > 0) {
            if (!group.way) way = [-1, 1].find(open) ?? 0;   // it fell straight down: any open side
            else if (open(group.way)) way = group.way;
        }
        if (way) {
            group.way = way;
            members[0].way = way;
            return;
        }
    }
    land(hazards, world, robot, members);
}

function step(world, robot, member, offset) {
    const from = member.index;
    const to = from + offset;
    const liquid = isLiquid(world.fluid[to]) ? world.fluid[to] : 0;
    for (const grid of [world.rock, world.gem, world.crack, world.hitsDone]) {
        grid[to] = grid[from];
        grid[from] = 0;
    }
    if (liquid) {   // the liquid changes places with the rock
        world.fluid[from] = liquid;
        world.fluid[to] = 0;
    }
    robot.events.push({ type: "opened", index: from });
    member.index = to;
    member.elapsed -= cellMs(member);
}

// The end of a fall. A slab or boulder that comes from high enough goes through soft or cracked rock.
function land(hazards, world, robot, members) {
    const { group } = members[0];
    const heavy = group.slab || world.rock[members[0].index] === ROCK.boulder;
    const gone = new Set(members);
    hazards.falling = hazards.falling.filter(other => !gone.has(other));
    if (world.rock[members[0].index] === ROCK.icicle) {
        shatter(hazards, world, robot, members[0].index);
        return;
    }
    if (!heavy || !group.dropped) return;

    const bottoms = bottomsOf(world, members);
    robot.events.push({ type: "slam", index: bottoms[0], size: members.length, dropped: group.dropped });
    if (group.slab) for (const { index } of members) world.crack[index] = config.tremor.settled;
    if (group.dropped < config.slab.smashFrom) return;

    let smashed = false;
    for (const below of bottoms.map(index => index + world.columns)) {
        const rock = rockAt(world, below);
        if (!rock || world.gem[below] || !(rock.soft || world.crack[below])) continue;
        shatter(hazards, world, robot, below, true);
        smashed = true;
    }
    if (smashed && bottomsOf(world, members).every(index => isFree(world, index + world.columns))) {
        group.dropped = -config.slab.smashFrom;   // much of its speed is spent
        for (const member of members) {
            member.elapsed = 0;
            hazards.falling.push(member);
        }
    }
}

// What lands on the robot breaks over it.
function crush(hazards, world, robot, members, struck) {
    const { group } = members[0];
    const kind = world.rock[members[0].index];
    const columns = new Set(struck.map(index => index % world.columns));
    const hitting = member => member.way || columns.has(member.index % world.columns);   // rolling, or above
    for (const { index } of members.filter(hitting)) {
        // A gem in it is picked up, if there is room.
        if (world.gem[index] && robot.cargo.length < stats(robot).cargoSize) robot.cargo.push(world.gem[index]);
        world.gem[index] = 0;
        shatter(hazards, world, robot, index);
    }
    for (const member of members) member.elapsed = 0;

    if (group.slab) {
        if (!hurt(robot, world, config.slab.damage, "slab")) bury(robot);
        return;
    }
    const cause = kind === ROCK.rubble ? "rubble" : kind === ROCK.boulder ? "boulder" : "earth";
    const wrecked = hurt(robot, world, config[config.rocks[kind - 1].key].damage, cause);
    if (!wrecked && cause === "earth") bury(robot);
}
