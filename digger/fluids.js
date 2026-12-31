// Sand and water, a step at a time. Only the cells in `active`, those near a recent change, are looked
// at, so a map at rest costs nothing. A step swaps values in world.fluid and does nothing else to it.
import { config } from "./config.js";
import { EMPTY, OIL, SAND, SLUMP, WATER, cellIndex, isGranular, isInside } from "./world.js";

const LATER = -1;   // no move this step, but one may be possible at the next

export function createFluids() {
    return {
        active: new Set(),
        elapsed: 0,
        side: -1   // which side is tried first, swapped every step so that neither is favoured
    };
}

// Something changed at `index`. What can move because of it is in that row or the one above, no
// further away than water looks for a drop.
export function wake(fluids, world, index) {
    const reach = Math.max(config.waterDropReach, config.sandDropReach, 1);
    const column = index % world.columns;
    const row = Math.floor(index / world.columns);
    for (let y = row - 1; y <= row; y++) {
        for (let x = column - reach; x <= column + reach; x++) {
            if (!isInside(world, x, y)) continue;
            const near = cellIndex(world, x, y);
            if (world.fluid[near]) fluids.active.add(near);
        }
    }
}

export function wakeAll(fluids, world) {
    for (let index = 0; index < world.fluid.length; index++) {
        if (world.fluid[index]) fluids.active.add(index);
    }
}

export function updateFluids(fluids, world, ms, occupied) {
    fluids.elapsed += ms;
    while (fluids.elapsed >= config.fluidStepMs) {
        fluids.elapsed -= config.fluidStepMs;
        stepFluids(fluids, world, occupied);
    }
}

export function stepFluids(fluids, world, occupied) {
    if (!fluids.active.size) return;
    const step = { side: fluids.side, occupied: new Set(occupied), moved: new Set() };
    fluids.side = -fluids.side;

    // Bottom row first, so that a column of fluid falls as one. A row's cells are listed when its
    // turn comes, which includes those woken by the rows below.
    // Only rows with something active are gone through: a move can wake no further up than one row.
    const live = new Uint8Array(world.rows);
    for (const index of fluids.active) live[Math.floor(index / world.columns)] = 1;
    for (let row = world.rows - 1; row >= 0; row--) {
        if (!live[row]) continue;
        const columns = [];
        for (let column = 0; column < world.columns; column++) {
            if (fluids.active.has(cellIndex(world, column, row))) columns.push(column);
        }
        if (columns.length && row) live[row - 1] = 1;
        for (const column of columns) moveCell(fluids, world, column, row, step);
    }
}

// Moves the fluid of an active cell if it can. The cell stops being active if it has nowhere to go.
function moveCell(fluids, world, column, row, step) {
    const index = cellIndex(world, column, row);
    if (step.moved.has(index)) return;   // one move per step
    const fluid = world.fluid[index];
    let target = null;
    if (fluid === SAND) target = sandTarget(world, column, row, step, config.sandDropReach);
    else if (fluid === SLUMP) target = sandTarget(world, column, row, step, 0);
    else if (fluid === WATER || fluid === OIL) target = waterTarget(world, column, row, step, fluid);
    if (target === LATER) return;
    fluids.active.delete(index);
    if (target === null) return;

    world.fluid[index] = world.fluid[target];   // nothing, or the water that sand sinks through
    world.fluid[target] = fluid;
    step.moved.add(target);
    if (world.fluid[index]) step.moved.add(index);
    fluids.active.add(target);
    wake(fluids, world, index);
    // Water arriving on top of water can push it along.
    const under = target + world.columns;
    if (under < world.fluid.length && world.fluid[under]) fluids.active.add(under);
}

// Below, else diagonally below, else, for sand, along the top of a heap towards a drop within `reach`.
// Sand and clay go through water, but never into the robot.
function sandTarget(world, column, row, step, reach) {
    for (const dx of [0, step.side, -step.side]) {
        // Never round a corner of rock, so that a closed pocket stays closed.
        if (!isHollow(world, column + dx, row) || !isHollow(world, column + dx, row + 1)) continue;
        const target = cellIndex(world, column + dx, row + 1);
        if (isGranular(world.fluid[target]) || step.occupied.has(target)) continue;
        return step.moved.has(target) ? LATER : target;
    }
    return reach ? slide(world, column, row, step, reach) : null;
}

// One cell along, towards the nearest drop. Sand can't go where the robot is, so for sand that is
// neither a way nor a drop: it would step off the robot's head and back again for ever.
function slide(world, column, row, step, reach) {
    const blocked = isGranular(world.fluid[cellIndex(world, column, row)]) ? step.occupied : undefined;
    const first = dropDistance(world, column, row, step.side, reach, blocked);
    const second = dropDistance(world, column, row, -step.side, reach, blocked);
    if (first === Infinity && second === Infinity) return null;
    return cellIndex(world, column + (first <= second ? step.side : -step.side), row);
}

// Below, else diagonally below, else one cell along the row towards the nearest drop. Without a drop
// in reach it stays put, unless there is water on top of it, which then pushes it along: pools level
// out, and it can't slosh about for ever.
function waterTarget(world, column, row, step, fluid) {
    // Water is the heavier: it sinks through petroleum, which rises.
    if (fluid === WATER && isHollow(world, column, row + 1) && world.fluid[cellIndex(world, column, row + 1)] === OIL) {
        return cellIndex(world, column, row + 1);
    }
    for (const dx of [0, step.side, -step.side]) {
        if (isHollow(world, column + dx, row) && isOpen(world, column + dx, row + 1)) {
            return cellIndex(world, column + dx, row + 1);
        }
    }
    const downhill = slide(world, column, row, step, config.waterDropReach);
    if (downhill !== null || !isInside(world, column, row - 1)) return downhill;
    if (world.fluid[cellIndex(world, column, row - 1)] !== fluid) return null;
    const side = [step.side, -step.side].find(dx => isOpen(world, column + dx, row));
    return side === undefined ? null : cellIndex(world, column + side, row);
}

// How far the nearest drop is on one side, going through open cells; Infinity if there is none in reach.
function dropDistance(world, column, row, side, reach, blocked) {
    const free = (x, y) => isOpen(world, x, y) && !blocked?.has(cellIndex(world, x, y));
    for (let distance = 1; distance <= reach; distance++) {
        const x = column + side * distance;
        if (!free(x, row)) break;
        if (free(x, row + 1)) return distance;
    }
    return Infinity;
}

// No rock there, though there may be fluid.
function isHollow(world, column, row) {
    return isInside(world, column, row) && world.rock[cellIndex(world, column, row)] === EMPTY;
}

// Neither rock nor fluid.
function isOpen(world, column, row) {
    return isHollow(world, column, row) && !world.fluid[cellIndex(world, column, row)];
}
