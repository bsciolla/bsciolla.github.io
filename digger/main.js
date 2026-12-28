import { config } from "./config.js";
import { createRobot, occupiedCells, press, release, releaseAll, update } from "./robot.js";
import { reveal } from "./fog.js";
import { generateWorld } from "./generate.js";
import { createFluids, updateFluids, wake, wakeAll } from "./fluids.js";
import { closeIfAway, createShop, shopKey } from "./shop.js";
import { clearSave, loadGame, saveGame } from "./save.js";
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
    const world = saved?.world ?? generateWorld(Math.floor(Math.random() * 2 ** 32));
    const robot = saved?.robot ?? createRobot();
    const fluids = createFluids();
    if (saved) wakeAll(fluids, world);
    const shop = createShop();
    const renderer = await createRenderer(document.getElementById("game"), world);
    const hud = createHud(renderer.app);   // after the renderer, so that it draws on top

    let sinceSave = 0;
    const save = () => {
        saveGame(storage, world, robot);
        sinceSave = 0;
    };
    if (!saved) save();   // so that a reload resumes this map

    window.addEventListener("keydown", event => {
        // Leave browser shortcuts such as Alt+Left alone.
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        const direction = arrows[event.key];
        if (direction) event.preventDefault();
        if (event.repeat) return;

        const money = robot.money;
        if (shopKey(shop, robot, event.key)) {
            event.preventDefault();
            releaseAll(robot);
            if (robot.money !== money) save();
        } else if (direction) {
            press(robot, direction);
        }
    });
    window.addEventListener("keyup", event => {
        if (arrows[event.key]) release(robot, arrows[event.key]);
    });
    // Key releases are lost while the window is away.
    window.addEventListener("blur", () => releaseAll(robot));

    document.getElementById("newWorld").addEventListener("click", event => {
        event.currentTarget.blur();   // or Enter would click it again
        releaseAll(robot);
        if (!confirm("Start a new world? The map, your money and your upgrades will be lost.")) return;
        renderer.app.ticker.stop();   // or it could save the old world again before the reload
        clearSave(storage);
        location.reload();
    });

    renderer.app.ticker.add(ticker => {
        const ms = ticker.deltaMS;
        update(robot, world, ms);
        for (const event of robot.events) {
            if (event.type === "opened") wake(fluids, world, event.index);
            else if (event.type === "base") save();
            else renderer.notify(event);
        }
        robot.events.length = 0;
        updateFluids(fluids, world, ms, occupiedCells(robot, world));
        reveal(world, robot.column, robot.row);
        closeIfAway(shop, robot);

        sinceSave += ms;
        if (sinceSave >= config.saveEveryMs) save();

        renderer.draw(robot, ms);
        hud.draw(robot, shop);
    });
}

start();
