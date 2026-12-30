import { config } from "./config.js";
import {
    createRobot, fireLaser, occupiedCells, placeCharge, placeLadder, placePlateau, placeTeleporter, press, pressJump, release, releaseAll, releaseJump, rescue, rideLift, stats, update, useKit
} from "./robot.js";
import { look } from "./fog.js";
import { generateWorld } from "./generate.js";
import { createFluids, updateFluids, wake, wakeAll } from "./fluids.js";
import { createHazards, notice, updateHazards } from "./hazards.js";
import { closeIfAway, createMenu, menuKey, repairAll, scrollKeys } from "./shop.js";
import { clearSave, loadGame, saveGame } from "./save.js";
import { createTalk, folkNear, greet, settle, talking, talkKey } from "./folk.js";
import { enterPlace, layPlaces } from "./layouts.js";
import { createRenderer } from "./render.js";
import { createHud } from "./hud.js";

const arrows = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };

// Some privacy settings make even reading window.localStorage throw.
function browserStorage() {
    try {
        return window.localStorage;
    } catch {
        return null;
    }
}

async function start() {
    const storage = browserStorage();
    const saved = loadGame(storage);
    const resumed = saved?.world;   // none for a new game, or one saved when maps were shallower
    const world = resumed ?? generateWorld(Math.floor(Math.random() * 2 ** 32));
    const robot = saved?.robot ?? createRobot();
    const fluids = createFluids();
    if (resumed) wakeAll(fluids, world);
    const hazards = createHazards();
    const menu = createMenu();
    const talk = createTalk();
    const renderer = await createRenderer(document.getElementById("game"), world);
    const hud = createHud(renderer.app);   // after the renderer, so that it draws on top

    let sinceSave = 0;
    const save = () => {
        saveGame(storage, world, robot);
        sinceSave = 0;
    };
    if (!saved) robot.items.ladder = config.startLadders;
    if (!resumed) save();   // so that a reload resumes this map
    if (saved && !resumed) hud.announce("The mine goes much deeper now: a new map, the same robot.");

    let running = true;
    const newWorld = () => {
        running = false;   // or it could save the old world again before the reload
        clearSave(storage);
        location.reload();
    };

    window.addEventListener("keydown", event => {
        // Leave browser shortcuts such as Alt+Left alone.
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        // While someone talks, keys only turn the pages.
        if (talking(talk)) {
            event.preventDefault();
            if (!event.repeat && talkKey(talk, robot, world, event.key) && !talking(talk)) save();
            return;
        }
        const direction = arrows[event.key];
        const scrolls = scrollKeys.includes(event.key);
        if (direction || scrolls || event.key === "Enter" || event.key === "Escape") event.preventDefault();
        const letter = event.key.toLowerCase();
        if (event.repeat && !(menu.open && scrolls)) return;   // only scrolling repeats

        const { money, hull } = robot;
        const { used, action } = menuKey(menu, robot, event.key);
        if (used) {
            releaseAll(robot);
            if (action === "rescue") rescue(robot, world);
            else if (action === "newWorld") {
                if (confirm("Start a new world? The map, your money and your upgrades will be lost.")) newWorld();
            } else if (robot.money !== money || robot.hull !== hull) save();
        } else if (direction) {
            press(robot, direction);
        } else if (letter === "d" && !menu.open) {
            pressJump(robot);
        } else if (letter === "r") {
            if (repairAll(robot)) save();
            else useKit(robot);
        } else if (letter === "c") {
            placeCharge(robot, world);
        } else if (letter === "l") {
            if (placeLadder(robot, world)) save();
        } else if (letter === "p" && !menu.open) {
            if (placePlateau(robot, world)) save();
        } else if (letter === "f" && !menu.open) {
            fireLaser(robot, world);
        } else if (letter === "e" && !menu.open) {
            if (rideLift(robot, world)) save();
        } else if (letter === "t" && !menu.open) {
            if (placeTeleporter(robot, world)) save();
        }
    });
    window.addEventListener("keyup", event => {
        if (arrows[event.key]) release(robot, arrows[event.key]);
        if (event.key.toLowerCase() === "d") releaseJump(robot);
    });
    // Key releases are lost while the window is away.
    window.addEventListener("blur", () => releaseAll(robot));

    renderer.app.ticker.add(ticker => {
        const paused = menu.open === "pause" || talking(talk);
        const ms = paused ? 0 : ticker.deltaMS;

        if (!paused) {
            // Rooms appear ahead of it, in the dark.
            for (const index of layPlaces(world, robot.row + config.places.ahead)) {
                if (world.fluid[index]) wake(fluids, world, index);
            }
            update(robot, world, ms);
            updateHazards(hazards, world, ms, robot);
        }
        if (!paused && !menu.open) {
            const someone = folkNear(world, robot);
            if (someone !== null) {
                greet(talk, someone);
                releaseAll(robot);
            }
            const place = enterPlace(world, robot);
            if (place) hud.announce(place);
        }
        // Handling an event may add more: the loop picks them up too.
        for (let i = 0; i < robot.events.length; i++) {
            const event = robot.events[i];
            if (event.type === "gameover") {
                newWorld();
                return;
            }
            if (event.type === "opened") {
                wake(fluids, world, event.index);
                settle(world, event.index);
            }
            notice(hazards, world, event, robot);
            if (["base", "spent", "found", "station"].includes(event.type)) save();
            renderer.notify(event);
            hud.notify(event);
        }
        robot.events.length = 0;
        if (!paused) updateFluids(fluids, world, ms, occupiedCells(robot, world));

        const { near, far } = stats(robot);
        look(world, robot.column, robot.row, near, far);
        closeIfAway(menu, robot);

        sinceSave += ms;
        if (sinceSave >= config.saveEveryMs) save();

        renderer.draw(robot, ms, hazards);
        hud.draw(robot, menu, talk, world);
    });

    // The ticker is driven from here: its own maxFPS skips frames unevenly.
    let last = -Infinity;
    let still = null;   // the row chosen in the pause menu on screen, or null while playing
    const frame = now => {
        if (!running) return;
        requestAnimationFrame(frame);
        if (now - last < config.minFrameMs) return;
        last = now;
        // Paused, nothing moves: drawn again only when the choice changes.
        const choice = menu.open === "pause" ? menu.choice : null;
        if (choice !== null && choice === still) {
            renderer.app.ticker.lastTime = now;   // so that the game doesn't jump ahead afterwards
            return;
        }
        still = choice;
        renderer.app.ticker.update(now);
    };
    requestAnimationFrame(frame);
}

start();
