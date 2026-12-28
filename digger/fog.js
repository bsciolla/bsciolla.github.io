import { cellIndex, isInside, isSolid } from "./world.js";

// Whether a cell is within `radius` of another: a rounded disc.
export function inSight(column, row, fromColumn, fromRow, radius) {
    const reach = radius + 0.5;
    return (column - fromColumn) ** 2 + (row - fromRow) ** 2 <= reach * reach;
}

// Nothing solid on the straight line between two cells, the ends not counted.
function clearLine(world, fromColumn, fromRow, column, row) {
    const steps = Math.max(Math.abs(column - fromColumn), Math.abs(row - fromRow));
    for (let i = 1; i < steps; i++) {
        const x = Math.round(fromColumn + (column - fromColumn) * i / steps);
        const y = Math.round(fromRow + (row - fromRow) * i / steps);
        if (isSolid(world, cellIndex(world, x, y))) return false;
    }
    return true;
}

// What the robot sees from a cell: everything within `near`, through rock, and up to `far` where
// the way is open. Sets world.visible, and world.revealed for good.
export function look(world, column, row, near, far) {
    world.visible.fill(0);
    for (let y = row - far; y <= row + far; y++) {
        for (let x = column - far; x <= column + far; x++) {
            if (!isInside(world, x, y) || !inSight(x, y, column, row, far)) continue;
            if (!inSight(x, y, column, row, near) && !clearLine(world, column, row, x, y)) continue;
            const index = cellIndex(world, x, y);
            world.visible[index] = 1;
            world.revealed[index] = 1;
        }
    }
}

// The surface is never in the dark.
export function isRevealed(world, column, row) {
    return row === 0 || world.revealed[cellIndex(world, column, row)] === 1;
}

export function isVisible(world, column, row) {
    return row === 0 || world.visible[cellIndex(world, column, row)] === 1;
}
