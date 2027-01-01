import { config } from "./config.js";
import {
    createRobot, fireLaser, occupiedCells, placeCharge, placeLadder, placePlateau, placeTeleporter, press, pressJump, release, releaseAll, releaseJump, rescue, rideLift, stats, update, useKit
} from "./robot.js";
import { look } from "./fog.js";
import { generateWorld } from "./generate.js";
import { createFluids, updateFluids, wake, wakeAll } from "./fluids.js";
import { createHazards, notice, updateHazards } from "./hazards.js";
import { createCritters, updateCritters } from "./critters.js";
import { closeIfAway, createMenu, menuKey, repairAll, scrollKeys, newGames } from "./shop.js";
import { clearSave, loadGame, saveGame, takeDifficulty } from "./save.js";
import { createTalk, folkNear, greet, settle, showFind, askReplace, talking, talkKey } from "./folk.js";
import { enterPlace, layPlaces } from "./layouts.js";
import { createRenderer } from "./render.js";
import { createHud } from "./hud.js";
import { createTouch, viewFor } from "./touch.js";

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
    // A small or touch screen gets a view of its own shape; turned round, the page starts again.
    const coarse = window.matchMedia("(pointer: coarse)").matches;
    const view = viewFor(window.innerWidth, window.innerHeight, coarse);
    if (view) {
        Object.assign(config, view);
        document.body.classList.add("small");
    }
    const storage = browserStorage();
    const saved = loadGame(storage);
    const resumed = saved?.world;   // none for a new game, or one saved when maps were shallower
    const world = resumed ?? generateWorld(Math.floor(Math.random() * 2 ** 32));
    const robot = saved?.robot ?? createRobot(takeDifficulty(storage));
    const fluids = createFluids();
    if (resumed) wakeAll(fluids, world);
    const hazards = createHazards();
    const critters = createCritters();
    const menu = createMenu();
    const talk = createTalk();
    const renderer = await createRenderer(document.getElementById("game"), world);
    const hud = createHud(renderer.app, { touch: coarse });   // after the renderer, so that it draws on top

    let sinceSave = 0;
    const save = () => {
        saveGame(storage, world, robot);
        sinceSave = 0;
    };
    if (!saved) robot.items.ladder = config.startLadders;
    if (!resumed) save();   // so that a reload resumes this map
    if (saved && !resumed) hud.announce("The mine goes much deeper now: a new map, the same robot.");

    let running = true;
    const newWorld = difficulty => {
        running = false;   // or it could save the old world again before the reload
        clearSave(storage, difficulty);
        location.reload();
    };

    const warning = difficulty => {
        const lost = "The map, your money and your upgrades will be lost.";
        if (difficulty === "normal") return `Start a new world? ${lost}`;
        const { damage, lives } = config.difficulties[difficulty];
        return `Start a ${difficulty} world? Damage is ×${damage}, and `
            + (lives === 1 ? "the first wreck" : `wreck number ${lives}`) + ` ends the game for good. ${lost}`;
    };

    // A key, from the keyboard or standing for a tap. `prevent` keeps the browser from using it too.
    const keyDown = (key, repeat, prevent = () => {}) => {
        const event = { key, repeat };
        // While someone talks, keys only turn the pages.
        if (talking(talk)) {
            prevent();
            if (!event.repeat && talkKey(talk, robot, world, event.key) && !talking(talk)) save();
            return;
        }
        const direction = arrows[event.key];
        const scrolls = scrollKeys.includes(event.key);
        if (direction || scrolls || event.key === "Enter" || event.key === "Escape") prevent();
        const letter = event.key.toLowerCase();
        if (event.repeat && !(menu.open && scrolls)) return;   // only scrolling repeats

        const { money, hull } = robot;
        const { used, action } = menuKey(menu, robot, event.key);
        if (used) {
            releaseAll(robot);
            if (action === "rescue") rescue(robot, world);
            else if (action in newGames) {
                if (confirm(warning(newGames[action]))) newWorld(newGames[action]);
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
    };
    const keyUp = key => {
        if (arrows[key]) release(robot, arrows[key]);
        if (key.toLowerCase() === "d") releaseJump(robot);
    };
    window.addEventListener("keydown", event => {
        // Leave browser shortcuts such as Alt+Left alone.
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        keyDown(event.key, event.repeat, () => event.preventDefault());
    });
    window.addEventListener("keyup", event => keyUp(event.key));
    // Key releases are lost while the window is away.
    window.addEventListener("blur", () => releaseAll(robot));

    const touch = createTouch({
        canvas: renderer.app.canvas, app: renderer.app, renderer, hud, robot, world, menu, talk, keyDown, keyUp,
        talkingNow: () => talking(talk)
    });
    if (view) {
        const tall = window.innerHeight > window.innerWidth;
        window.addEventListener("resize", () => {
            if (window.innerHeight > window.innerWidth === tall) return;
            save();
            location.reload();
        });
    }

    renderer.app.ticker.add(ticker => {
        const paused = menu.open === "pause" || talking(talk);
        const ms = paused ? 0 : ticker.deltaMS;
        // While the screen is blacked out nothing happens: only the drawing goes on.
        const frozen = paused || renderer.blackout();

        if (!frozen) {
            // Rooms appear ahead of it, in the dark.
            for (const index of layPlaces(world, robot.row + config.places.ahead)) {
                if (world.fluid[index]) wake(fluids, world, index);
            }
            update(robot, world, ms);
            updateCritters(critters, world, ms, robot, hazards);
            updateHazards(hazards, world, ms, robot);
        }
        if (!frozen && !menu.open) {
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
                if (robot.difficulty !== "normal") alert(`That was your last life. A new ${robot.difficulty} world begins.`);
                newWorld(robot.difficulty);
                return;
            }
            if (event.type === "opened") {
                wake(fluids, world, event.index);
                settle(world, event.index);
            }
            notice(hazards, world, event, robot);
            if (event.type === "confirmReplace") {
                askReplace(talk);
                releaseAll(robot);
            }
            // A curio is held up to be read: the game waits.
            if (event.type === "found") {
                showFind(talk, event.id);
                releaseAll(robot);
            }
            if (["base", "spent", "found", "station"].includes(event.type)) save();
            renderer.notify(event);
            hud.notify(event);
        }
        robot.events.length = 0;
        if (!frozen) updateFluids(fluids, world, ms, occupiedCells(robot, world));

        const { near, far } = stats(robot);
        look(world, robot.column, robot.row, near, far);
        closeIfAway(menu, robot);

        sinceSave += ms;
        if (sinceSave >= config.saveEveryMs) save();

        renderer.draw(robot, ms, hazards, critters);
        hud.draw(robot, menu, talk, world);
        touch.update();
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
