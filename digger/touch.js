// Playing with a finger or the mouse: the view sized to a small screen, taps that stand for the
// arrows, and a toolbar for the other keys. Everything ends up as a key handed to main.js.
import { config } from "./config.js";
import { LADDER, WATER, cellIndex, isSolid } from "./world.js";
import { stats } from "./robot.js";

export const toolbarWidth = 56;     // one column of buttons, in CSS pixels
const shortHeight = 520;            // below this the buttons go in two columns (as in digger.html)
const shortSide = 440;              // cells of 40: eleven of them across the short side of a phone
const dismissMs = 400;              // a dialog just opened isn't closed by a tap meant for the game

// The view for a window this size, or null where the usual one does: a mouse and room to spare.
export function viewFor(width, height, coarse) {
    if (!coarse && width >= 880 && height >= 700) return null;
    const free = width - toolbarWidth * (height <= shortHeight ? 2 : 1);
    const ratio = free / height;
    const clamp = (value, low, high) => Math.round(Math.min(high, Math.max(low, value)));
    if (ratio < 1) {
        const hudHeight = 56;       // the top bar takes two lines
        return { viewWidth: shortSide, viewHeight: clamp(shortSide / ratio - hudHeight, 440, 1100), hudHeight };
    }
    const viewWidth = clamp(shortSide * ratio, 440, 1200);
    const hudHeight = viewWidth < 700 ? 56 : config.hudHeight;
    return { viewWidth, viewHeight: shortSide - hudHeight, hudHeight };
}

// Up, for a finger: drill what is just above, climb a ladder or swim; otherwise jump.
export function upKey(robot, world) {
    const here = cellIndex(world, robot.column, robot.row);
    const roofed = robot.row > 0 && isSolid(world, here - world.columns);
    const climbs = robot.climbing || (world.built[here] & LADDER) || world.fluid[here] === WATER;
    return roofed || climbs ? "ArrowUp" : "d";
}

// The keys a press stands for, from where it is relative to the robot, in pixels of the view.
// Up and to a side is both, so as to jump along.
export function tapKeys(dx, dy, up) {
    const side = dx < 0 ? "ArrowLeft" : "ArrowRight";
    const [across, along] = [Math.abs(dx), Math.abs(dy)];
    if (across >= along) return dy < 0 && along > across * 0.6 ? [side, up] : [side];
    if (dy > 0) return ["ArrowDown"];
    return across > along * 0.6 ? [side, up] : [up];
}

const buttons = [
    { key: "Escape", icon: "☰", name: "Menu" },
    { key: "Enter", icon: "🏠", name: "Shop" },
    { key: "r", icon: "🔧", name: "Repair", count: robot => robot.items.kit },
    { key: "c", icon: "💣", name: "Charge", count: robot => robot.items.charge },
    { key: "l", icon: "🪜", name: "Ladder", count: robot => robot.items.ladder },
    { key: "p", icon: "➖", name: "Plateau", count: robot => robot.items.plateau },
    { key: "t", icon: "🌀", name: "Teleport", count: robot => robot.items.teleporter },
    {
        key: "f", icon: "⚡", name: "Laser",
        count: robot => Math.max(0, stats(robot).laserShots - robot.laserUsed)
    },
    { key: "e", icon: "🛗", name: "Lift" }
];

// Wires the toolbar and the pointer to `keyDown` and `keyUp`. Returns { update() } for each frame.
export function createTouch({ canvas, app, renderer, hud, robot, world, menu, talk, keyDown, keyUp, talkingNow }) {
    const page = canvas.ownerDocument;
    const bar = page.getElementById("tools");
    const press = key => {
        keyDown(key, false);
        keyUp(key);
    };

    const counts = buttons.map(({ key, icon, name, count }) => {
        const button = bar.appendChild(page.createElement("button"));
        button.type = "button";
        button.title = `${name} (${key === "Escape" ? "Esc" : key.toUpperCase()})`;
        button.innerHTML = `<span>${icon}</span><small>${name}</small>`;
        const note = button.appendChild(page.createElement("b"));
        // On the way down, and without taking the focus: Enter must not press the button again.
        button.addEventListener("pointerdown", event => {
            event.preventDefault();
            press(key);
        });
        return { note, count, shown: null };
    });

    // The yes and no of the one question the game asks.
    const answers = page.getElementById("answers");
    for (const button of answers.querySelectorAll("button")) {
        button.addEventListener("pointerdown", event => {
            event.preventDefault();
            press(button.dataset.key);
        });
    }

    const held = new Map();     // pointer id to the keys it holds down
    let openedAt = 0;
    let wasTalking = false;

    const inView = event => {
        const box = canvas.getBoundingClientRect();
        return {
            x: (event.clientX - box.left) * app.screen.width / box.width,
            y: (event.clientY - box.top) * app.screen.height / box.height
        };
    };

    const letGo = (id, keep = []) => {
        const keys = held.get(id) ?? [];
        const others = [...held].filter(([other]) => other !== id).flatMap(([, list]) => list);
        for (const key of keys) if (!keep.includes(key) && !others.includes(key)) keyUp(key);
    };

    const steer = (id, point) => {
        const at = renderer.robotOnScreen();
        const keys = tapKeys(point.x - at.x, point.y - at.y, upKey(robot, world));
        const before = held.get(id) ?? [];
        // A finger held still keeps its keys: up doesn't turn from drilling into jumping under it.
        const same = list => list.map(key => key === "d" ? "ArrowUp" : key).join();
        if (same(keys) === same(before)) return;
        letGo(id, keys);
        held.set(id, keys);
        for (const key of keys) if (!before.includes(key)) keyDown(key, false);
    };

    canvas.addEventListener("pointerdown", event => {
        event.preventDefault();
        if (talkingNow()) {
            if (performance.now() - openedAt > dismissMs) press(talk.replace ? "n" : "Enter");
            return;
        }
        const point = inView(event);
        if (menu.open) {
            const row = hud.rowAt(menu, point);
            if (row === null) {
                if (menu.open === "base") press("Escape");
            } else if (row >= 0) {
                menu.choice = row;
                press("Enter");
            }
            return;
        }
        canvas.setPointerCapture(event.pointerId);
        steer(event.pointerId, point);
    });
    canvas.addEventListener("pointermove", event => {
        if (held.has(event.pointerId) && !menu.open && !talkingNow()) steer(event.pointerId, inView(event));
    });
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
        canvas.addEventListener(type, event => {
            letGo(event.pointerId);
            held.delete(event.pointerId);
        });
    }
    canvas.addEventListener("contextmenu", event => event.preventDefault());

    return {
        update() {
            const now = talkingNow();
            if (now && !wasTalking) {
                openedAt = performance.now();
                held.clear();
            }
            wasTalking = now;
            answers.hidden = !talk.replace;
            for (const entry of counts) {
                const value = entry.count?.(robot);
                const text = value === undefined ? "" : value === Infinity ? "∞" : String(value);
                if (text !== entry.shown) entry.note.textContent = entry.shown = text;
            }
        }
    };
}
