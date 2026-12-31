// Animals that dig their way about near the robot. Near the surface they are harmless: they shove it
// and go on through. Deeper they hurt, and bring galleries down behind them. None of them ever goes
// after the robot: they wander. They aren't saved, only the tunnels they leave. No PixiJS.
import { config } from "./config.js";
import { FLOOR, ROCK, EMPTY, breakCell, cellIndex, isBase, isGranular, isInside, liftAt, materialAt, rockAt } from "./world.js";
import { hurt } from "./robot.js";
import { quake } from "./hazards.js";

const ways = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const topRow = 3;   // the surface and what is just under it stay whole

export function createCritters() {
    return { list: [], wait: config.critters.everyMs, met: new Set() };   // stretches that have had theirs
}

// `trail` holds the cells of its body, head first; `progress` is how far the head has come into its
// cell, from 0 to 1.
export function addCritter(critters, key, column, row, way = [1, 0]) {
    const kind = config.critters.kinds.find(entry => entry.key === key);
    const critter = { kind, trail: [[column, row]], way, progress: 1, steps: 0, bumpMs: 0, gone: false };
    critters.list.push(critter);
    return critter;
}

export function updateCritters(critters, world, ms, robot, hazards) {
    const { everyMs, despawn } = config.critters;
    critters.wait -= ms;
    if (critters.wait <= 0) {
        critters.wait += everyMs;
        spawn(critters, world, robot);
    }
    for (const critter of critters.list) {
        critter.bumpMs = Math.max(0, critter.bumpMs - ms);
        critter.progress += ms / critter.kind.stepMs;
        if (critter.progress >= 1) {
            critter.progress = Math.min(critter.progress - 1, 1);
            step(critter, world, robot, hazards);
        }
        meet(critter, world, robot);
        const [column, row] = critter.trail[0];
        if (Math.max(Math.abs(column - robot.column), Math.abs(row - robot.row)) > despawn) critter.gone = true;
    }
    critters.list = critters.list.filter(critter => !critter.gone);
}

// One of the kinds that live at this depth appears in the rock, some way off.
function spawn(critters, world, robot) {
    const { most, near, far, kinds, everyRows } = config.critters;
    const stretch = Math.floor(robot.row / everyRows);
    if (critters.list.length >= most || critters.met.has(stretch)) return;
    const pick = (low, high) => low + Math.floor(world.random() * (high - low + 1));
    for (let attempt = 0; attempt < 12; attempt++) {
        const column = pick(Math.max(1, robot.column - far), Math.min(world.columns - 2, robot.column + far));
        const row = pick(Math.max(topRow, robot.row - near), Math.min(world.rows - 2, Math.max(robot.row, topRow) + near));
        if (Math.max(Math.abs(column - robot.column), Math.abs(row - robot.row)) < near) continue;
        const fitting = kinds.filter(({ rows: [from, to] }) => row >= from && row <= to);
        if (!fitting.length) continue;
        const kind = fitting[pick(0, fitting.length - 1)];
        if (!mayEnter(world, kind, column, row)) continue;
        addCritter(critters, kind.key, column, row, ways[pick(0, 1)]);
        critters.met.add(stretch);
        return;
    }
}

// Rock it can chew, or open air beside rock. It keeps off liquids and sand, gems, finds and people, what the
// player has built, and the base and the lifts; the harmless ones don't dig beside a pocket either.
export function mayEnter(world, kind, column, row) {
    if (!isInside(world, column, row) || column < 1 || column > world.columns - 2 || row < topRow) return false;
    const index = cellIndex(world, column, row);
    if (world.fluid[index] || world.gem[index] || world.find[index] || world.folk[index]) return false;
    if (isBase(column, row) || liftAt(column, row) || liftAt(column, row - 1)) return false;
    const rock = world.rock[index];
    // In the open it keeps to the walls and floors: it doesn't fly across caves.
    if (rock === EMPTY) return [-1, 0, 1].some(dy => [-1, 0, 1].some(dx => world.rock[cellIndex(world, column + dx, row + dy)] !== EMPTY));
    if (rock === FLOOR || rock === ROCK.obsidian || rock === ROCK.hot || rock === ROCK.gas || rock === ROCK.boulder) return false;
    if (rockAt(world, index).hits > kind.hits) return false;
    return kind.damage > 0
        || ![index - 1, index + 1, index - world.columns, index + world.columns].some(other => world.fluid[other] || isGranular(world.fluid[other]));
}

// Mostly straight on, now and then turning, more often level than up or down.
function step(critter, world, robot, hazards) {
    const { kind } = critter;
    const [column, row] = critter.trail[0];
    const back = ([dx, dy]) => dx === -critter.way[0] && dy === -critter.way[1];
    const turn = world.random() < 0.18;
    const others = ways.filter(way => !back(way))
        .map(way => ({ way, luck: world.random() * (way[0] ? 3 : 1) + (!turn && way === critter.way ? 10 : 0) }))
        .sort((a, b) => b.luck - a.luck)
        .map(entry => entry.way);
    const way = [...others, [-critter.way[0], -critter.way[1]]]
        .find(([dx, dy]) => mayEnter(world, kind, column + dx, row + dy));
    critter.steps++;
    if (!way || critter.steps > kind.life) {
        critter.gone = true;
        return;
    }
    critter.way = ways.find(([dx, dy]) => dx === way[0] && dy === way[1]);
    const to = [column + way[0], row + way[1]];
    const index = cellIndex(world, ...to);
    if (world.rock[index] !== EMPTY) {
        const material = materialAt(world, index);
        breakCell(world, index);
        robot.events.push({ type: "dug", index, material }, { type: "opened", index });
    }
    critter.trail.unshift(to);
    critter.trail.length = Math.min(critter.trail.length, kind.length);
    if (kind.collapseEvery && critter.steps % kind.collapseEvery === 0) cave(critter, world, robot, hazards);
}

// The roof over its tail cracks through and comes down.
function cave(critter, world, robot, hazards) {
    const [column, row] = critter.trail.at(-1);
    const roof = [];
    for (let y = row - 2; y < row; y++) {
        for (let x = column - 2; x <= column + 2; x++) {
            if (y >= topRow && isInside(world, x, y) && !liftAt(x, y) && !liftAt(x, y - 1)) roof.push(cellIndex(world, x, y));
        }
    }
    quake(hazards, world, roof);
    robot.events.push({ type: "rumble", index: cellIndex(world, column, row) });
}

// Where each part of its body is, in cells, on its way from one cell to the next.
export function segments(critter) {
    return critter.trail.map(([column, row], n) => {
        const [fromColumn, fromRow] = critter.trail[n + 1] ?? [column, row];
        const share = Math.min(critter.progress, 1);
        return [fromColumn + (column - fromColumn) * share + 0.5, fromRow + (row - fromRow) * share + 0.5];
    });
}

// Running into the robot: it is thrown aside, and hurt by the deep ones.
function meet(critter, world, robot) {
    const { push, hop, cooldownMs } = config.critters;
    if (critter.bumpMs > 0 || robot.atBase) return;
    const touching = segments(critter).find(([x, y]) => Math.abs(x - robot.x) < 0.75 && Math.abs(y - robot.y) < 0.75);
    if (!touching) return;
    critter.bumpMs = cooldownMs;
    const index = cellIndex(world, robot.column, robot.row);
    robot.events.push({ type: "bumped", index });
    if (critter.kind.damage && hurt(robot, world, critter.kind.damage, "beast")) return;
    const side = critter.way[0] || Math.sign(robot.x - touching[0]) || 1;
    Object.assign(robot, { vx: side * push, vy: -hop, standing: false, sliding: false, climbing: false, jumping: false, peak: robot.y });
}
