// Buying upgrades at the base. No PixiJS: hud.js draws the panel.
import { config } from "./config.js";
import { isBase } from "./world.js";

export const tracks = ["motors", "drill", "cargo"];

// The shop only serves a robot standing still on a base cell.
export function canShop(robot) {
    return isBase(robot.column, robot.row) && !robot.move;
}

// Price of the next level, or null when the track is maxed.
export function upgradeCost(robot, track) {
    return config.upgradeCosts[robot.upgrades[track]] ?? null;
}

export function buy(robot, track) {
    const cost = upgradeCost(robot, track);
    if (!canShop(robot) || cost === null || robot.money < cost) return false;
    robot.money -= cost;
    robot.upgrades[track]++;
    return true;
}

export function createShop() {
    return { open: false, choice: 0 };   // choice: position in tracks
}

// Handles a KeyboardEvent.key. True if the shop used it, so that it must not drive the robot.
export function shopKey(shop, robot, key) {
    if (!canShop(robot)) return false;

    const shortcut = ["1", "2", "3"].indexOf(key);
    if (shortcut >= 0) {
        buy(robot, tracks[shortcut]);
        return true;
    }
    if (!shop.open) {
        if (key !== "Enter") return false;
        shop.open = true;
        return true;
    }
    switch (key) {
        case "ArrowUp":
            shop.choice = (shop.choice + tracks.length - 1) % tracks.length;
            return true;
        case "ArrowDown":
            shop.choice = (shop.choice + 1) % tracks.length;
            return true;
        case "Enter":
            buy(robot, tracks[shop.choice]);
            return true;
        case "Escape":
            shop.open = false;
            return true;
        case "ArrowLeft":
        case "ArrowRight":
            shop.open = false;   // and the robot drives off
            return false;
        default:
            return false;
    }
}

export function closeIfAway(shop, robot) {
    if (!canShop(robot)) shop.open = false;
}
