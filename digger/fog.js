import { config } from "./config.js";
import { cellIndex, isInside } from "./world.js";

// Sight is a disc of radius config.sightRadius around the robot, through rock.
export function inSight(column, row, fromColumn, fromRow) {
    const reach = config.sightRadius + 0.5;
    return (column - fromColumn) ** 2 + (row - fromRow) ** 2 <= reach * reach;
}

export function reveal(world, column, row) {
    const radius = config.sightRadius;
    for (let y = row - radius; y <= row + radius; y++) {
        for (let x = column - radius; x <= column + radius; x++) {
            if (isInside(world, x, y) && inSight(x, y, column, row)) world.revealed[cellIndex(world, x, y)] = 1;
        }
    }
}

// The surface is never in the dark.
export function isRevealed(world, column, row) {
    return row === 0 || world.revealed[cellIndex(world, column, row)] === 1;
}
