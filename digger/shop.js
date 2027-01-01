// What money buys, and the keys of the base and pause menus. No PixiJS: hud.js draws the panels.
import { config } from "./config.js";
import { stats } from "./robot.js";
import { isBase } from "./world.js";

export const tracks = ["motors", "drill", "cargo", "hull", "armour", "shocks", "jump", "claws", "jetpack", "laser", "lamp", "shield"];

// The rows of the two menus, from the top.
export const baseRows = ["repair", ...tracks, ...Object.keys(config.items)];
// The rows that start over, with the difficulty of each. They are confirmed before anything happens.
export const newGames = { newWorld: "normal", newHard: "hard", newNightmare: "nightmare" };
export const pauseRows = ["continue", "rescue", ...Object.keys(newGames)];

const pageRows = 5;     // how far Page Up and Page Down go
// The keys that move through a menu: held down, they repeat.
export const scrollKeys = ["ArrowUp", "ArrowDown", "PageUp", "PageDown"];

// The base menu as it opens: repair, then the rest from the cheapest; what can't be bought more, last.
export function baseOrder(robot) {
    const price = row => {
        if (tracks.includes(row)) return upgradeCost(robot, row) ?? Infinity;
        const { price, max } = config.items[row];
        return robot.items[row] < max ? price : Infinity;
    };
    const [repair, ...rest] = baseRows;
    return [repair, ...rest.sort((a, b) => price(a) === price(b) ? 0 : price(a) - price(b))];
}

// The base only serves a robot standing on it.
export function canShop(robot) {
    return isBase(robot.column, robot.row) && robot.standing;
}

// Price of the next level, or null when the track is maxed.
export function upgradeCost(robot, track) {
    const levels = config.upgrades[track].length - 1;
    const costs = config.ownUpgradeCosts[track] ?? (levels === config.shortUpgradeCosts.length ? config.shortUpgradeCosts : config.upgradeCosts);
    return costs[robot.upgrades[track]] ?? null;
}

export function buy(robot, track) {
    const cost = upgradeCost(robot, track);
    if (!canShop(robot) || cost === null || robot.money < cost) return false;
    const { maxHull } = stats(robot);
    robot.money -= cost;
    robot.upgrades[track]++;
    robot.hull += stats(robot).maxHull - maxHull;   // a bigger hull comes with its new points
    const { jetTime, gripTime } = stats(robot);   // and new claws or jetpack are ready to use
    Object.assign(robot, { jetMs: jetTime, gripMs: gripTime, jetSpent: false, gripSpent: false });
    return true;
}

// A repair kit or a charge, to take away.
export function buyItem(robot, kind) {
    const { price, max } = config.items[kind];
    if (!canShop(robot) || robot.items[kind] >= max || robot.money < price) return false;
    robot.money -= price;
    robot.items[kind]++;
    return true;
}

// The hull points missing, those the money can restore, and what they cost.
export function repairOffer(robot) {
    const missing = Math.max(0, stats(robot).maxHull - robot.hull);
    const points = Math.min(missing, Math.floor(robot.money / config.repairPrice));
    return { missing, points, price: points * config.repairPrice };
}

// True if some hull was restored. It works while driving across the base too, so that R does not
// spend a kit there.
export function repairAll(robot) {
    const { points, price } = repairOffer(robot);
    if (!isBase(robot.column, robot.row) || points <= 0) return false;
    robot.money -= price;
    robot.hull += points;
    return true;
}

// What calling a rescue from here would cost; robot.js takes it.
export function rescueFee(robot) {
    return Math.min(robot.money, config.rescueFee + robot.row);
}

export function createMenu() {
    // open: null, "base" or "pause"; choice: position in its rows. The base rows keep their order while
    // the menu is open, so that buying doesn't move them about.
    return { open: null, choice: 0, rows: baseRows };
}

// Handles a KeyboardEvent.key. `used` keys must not drive the robot; `action`, "rescue" or
// one that starts over, is for the caller to carry out.
export function menuKey(menu, robot, key) {
    closeIfAway(menu, robot);
    if (key === "Escape") {
        menu.open = menu.open ? null : "pause";
        menu.choice = 0;
        return { used: true };
    }
    if (menu.open === "pause") return pauseKey(menu, key);
    if (menu.open === "base") return { used: baseKey(menu, robot, key) };

    if (key !== "Enter" || !canShop(robot)) return { used: false };
    menu.open = "base";
    menu.choice = 0;
    menu.rows = baseOrder(robot);
    return { used: true };
}

export function closeIfAway(menu, robot) {
    if (menu.open === "base" && !canShop(robot)) menu.open = null;
}

// Up and down go round the rows; Page Up and Page Down jump, and stop at the ends.
function moveChoice(menu, key, count) {
    if (key === "PageUp") menu.choice = Math.max(0, menu.choice - pageRows);
    else if (key === "PageDown") menu.choice = Math.min(count - 1, menu.choice + pageRows);
    else menu.choice = (menu.choice + (key === "ArrowUp" ? count - 1 : 1)) % count;
}

// The game is paused: no key reaches the robot.
function pauseKey(menu, key) {
    if (scrollKeys.includes(key)) moveChoice(menu, key, pauseRows.length);
    if (key !== "Enter") return { used: true };

    const row = pauseRows[menu.choice];
    // A new world is confirmed first: the menu stays, for whoever says no.
    if (!(row in newGames)) menu.open = null;
    return row === "continue" ? { used: true } : { used: true, action: row };
}

// True if the base menu used the key.
function baseKey(menu, robot, key) {
    switch (key) {
        case "ArrowUp":
        case "ArrowDown":
        case "PageUp":
        case "PageDown":
            moveChoice(menu, key, baseRows.length);
            return true;
        case "Enter": {
            const row = menu.rows[menu.choice];
            if (row === "repair") repairAll(robot);
            else if (tracks.includes(row)) buy(robot, row);
            else buyItem(robot, row);
            return true;
        }
        case "ArrowLeft":
        case "ArrowRight":
            menu.open = null;   // and the robot walks off
            return false;
        default:
            return false;
    }
}
