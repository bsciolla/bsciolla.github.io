// The top bar, the base and pause panels and the messages. PixiJS comes from the page as the
// global PIXI. Nothing here touches it until createHud runs.
import { config } from "./config.js";
import { stats } from "./robot.js";
import { FINDS } from "./finds.js";
import { folkAt, giftWords, talking } from "./folk.js";
import { RANKS, rankOf } from "./look.js";
import {
    baseRows, canShop, pauseRows, repairOffer, rescueFee, tracks, upgradeCost
} from "./shop.js";

const names = {
    repair: "Repair", motors: "Motors", drill: "Drill", cargo: "Cargo", hull: "Hull",
    shocks: "Shock absorbers", jump: "Jump", claws: "Climbing claws", jetpack: "Jetpack", laser: "Mining laser", teleporter: "Teleporter pair", lamp: "Lamp", shield: "Heat shield",
    kit: "Repair kit", charge: "Charge", ladder: "Ladder", plateau: "Plateau",
    continue: "Continue", rescue: "Call rescue", newWorld: "New world"
};
// What a level of the claws does on walls: sliding time, jumps, and uses before the base.
const many = n => n === Infinity ? "∞" : n;
const clawLevel = level => level
    ? `${many(config.upgrades.claws[level] / 1000)} s slide, ${many(config.wallJumps[level])} jump${level > 1 ? "s" : ""} ×${many(config.uses.claws[level])}`
    : "none";
// What the values of each upgrade count.
const units = {
    motors: "ms per cell", drill: "ms per hit", cargo: "finds", hull: "points",
    shocks: "cells of safe fall", jump: "cells high", claws: "(walls)", jetpack: "ms thrust (D twice)", laser: "shots (F)", lamp: "sight", shield: "per s on hot rock"
};
const itemEffects = {
    kit: `+${config.items.kit.repair} hull · R`,
    charge: "blows up rock · C",
    ladder: "climb a shaft, 10 cells · L",
    plateau: "floor, or prop for a ceiling · P",
    teleporter: "both ends within 10 cells · T"
};

const white = 0xffffff;
const grey = 0x8c8c8c;
const red = 0xff4444;
const green = 0x3fa34d;

const lowHull = 0.3;        // share of the hull below which its bar turns red
const messageMs = 3000;
const fadeMs = 900;         // the end of messageMs, spent fading
const hullWidth = 110;

const panelWidth = 580;
const rowHeight = 24;
const sectionGap = 8;       // under repair
const padding = 8;

// Where a row of the base menu starts, inside the panel.
function rowY(n) {
    return padding + n * rowHeight + sectionGap * (n > 0);
}

// What a row of the base menu says, and whether Enter would buy anything.
function describe(robot, row) {
    if (row === "repair") {
        const { missing, points, price } = repairOffer(robot);
        const partial = points > 0 && points < missing;
        return {
            level: `${robot.hull}/${stats(robot).maxHull}`,
            effect: !missing ? "nothing to repair" : partial ? `+${points} of ${missing} hull` : `+${missing} hull`,
            price: !missing ? "-" : points ? price : missing * config.repairPrice,
            open: points > 0
        };
    }
    if (tracks.includes(row)) {
        const level = robot.upgrades[row];
        const values = config.upgrades[row];
        const cost = upgradeCost(robot, row);
        const uses = config.uses[row];
        const show = n => {
            const value = Array.isArray(values[n]) ? values[n].join("/") : values[n];
            if (!uses || !n) return value;
            return `${value}×${uses[n] === Infinity ? "∞" : uses[n]}`;
        };
        let effect = cost === null
            ? `${show(level)} ${units[row]}`
            : `${show(level)} → ${show(level + 1)} ${units[row]}`;
        if (row === "claws") effect = cost === null ? clawLevel(level) : `${level ? clawLevel(level) : "walls:"} → ${clawLevel(level + 1)}`;
        if (row === "drill" && level + 1 === config.obsidianDrillLevel) effect += ", cuts obsidian";
        return {
            level: `level ${level}/${values.length - 1}`,
            effect,
            price: cost ?? "max",
            open: cost !== null && robot.money >= cost
        };
    }
    const { price, max } = config.items[row];
    const count = robot.items[row];
    return {
        level: `${count}/${max}`,
        effect: itemEffects[row],
        price: count < max ? price : "full",
        open: count < max && robot.money >= price
    };
}

export function createHud(app) {
    function label(parent, x, y, fontSize = 16, outlined = false) {
        const style = { fill: white, fontSize, fontFamily: "sans-serif" };
        if (outlined) style.stroke = { color: config.colors.outline, width: 4 };
        const text = new PIXI.Text({ text: "", style });
        text.position.set(x, y);
        parent.addChild(text);
        return text;
    }

    function container(parent, x = 0, y = 0) {
        const node = new PIXI.Container();
        node.position.set(x, y);
        parent.addChild(node);
        return node;
    }

    // The framed background of a panel, with the bar that marks the chosen row.
    function frame(panel, width, height, barHeight) {
        const back = new PIXI.Graphics()
            .roundRect(0, 0, width, height, 8)
            .fill({ color: config.colors.hud, alpha: 0.93 })
            .stroke({ width: 2, color: config.colors.base });
        const highlight = new PIXI.Graphics()
            .rect(6, 0, width - 12, barHeight)
            .fill({ color: config.colors.base, alpha: 0.45 });
        panel.addChild(back, highlight);
        return highlight;
    }

    // The top bar.
    const bar = new PIXI.Graphics()
        .rect(0, 0, config.viewWidth, config.hudHeight)
        .fill(config.colors.hud);
    app.stage.addChild(bar);
    const money = label(app.stage, 10, 6);
    label(app.stage, 128, 6).text = "Hull";
    const gauge = new PIXI.Graphics().rect(0, 0, hullWidth, 18).fill(0x3a3a3a);
    const gaugeFill = new PIXI.Graphics().rect(0, 0, hullWidth, 18).fill(white);
    gauge.position.set(166, 7);
    gaugeFill.position.set(166, 7);
    app.stage.addChild(gauge, gaugeFill);
    const hull = label(app.stage, 166 + hullWidth / 2, 8, 13, true);
    hull.anchor.set(0.5, 0);
    const lives = label(app.stage, 290, 6);
    const cargo = label(app.stage, 360, 6);
    const kits = label(app.stage, 472, 6);
    const charges = label(app.stage, 534, 6);
    const laid = label(app.stage, 10, config.hudHeight + 6, 14, true);   // under the bar, which is full
    const charged = label(app.stage, 10, config.hudHeight + 26, 14, true);
    const depth = label(app.stage, config.viewWidth - 10, 7, 15);
    depth.anchor.set(1, 0);

    // At the bottom of the view, away from the robot.
    const hint = label(app.stage, config.viewWidth / 2, config.hudHeight + config.viewHeight - 28, 15, true);
    hint.anchor.set(0.5, 0);
    hint.text = "Enter: base menu";

    // The base menu, under the first row of the view, where the robot is while at the base.
    const baseHeight = rowY(baseRows.length - 1) + rowHeight + 30;
    const basePanel = container(app.stage,
        (config.viewWidth - panelWidth) / 2, config.hudHeight + 2 * config.cellSize + 8);
    const baseHighlight = frame(basePanel, panelWidth, baseHeight, rowHeight);
    const baseTexts = new Map(baseRows.map(row => {
        const line = container(basePanel);   // moved to where the menu has the row
        const texts = {
            name: label(line, 18, 3, 15),
            level: label(line, 160, 3, 13),
            effect: label(line, 245, 3, 13),
            price: label(line, panelWidth - 18, 3, 15)
        };
        texts.name.text = names[row];
        texts.price.anchor.set(1, 0);
        return [row, { line, texts }];
    }));
    const keys = label(basePanel, panelWidth / 2, baseHeight - 24, 13);
    keys.anchor.set(0.5, 0);
    keys.tint = grey;
    keys.text = "Up/Down, PgUp/PgDn: choose · Enter: buy · Left/Right: drive off · Esc: close";

    // Below the robot and clear of the base menu.
    const message = label(app.stage, config.viewWidth / 2, config.hudHeight + config.viewHeight - 90, 20, true);
    message.anchor.set(0.5);
    message.style.align = "center";
    message.visible = false;
    let messageEnd = 0;

    // Someone talking, in a box along the bottom of the view.
    const talkWidth = 660;
    const talkHeight = 150;
    const speech = container(app.stage,
        (config.viewWidth - talkWidth) / 2, config.hudHeight + config.viewHeight - talkHeight - 12);
    speech.addChild(new PIXI.Graphics()
        .roundRect(0, 0, talkWidth, talkHeight, 12)
        .fill({ color: config.colors.hud, alpha: 0.95 })
        .stroke({ width: 3, color: config.colors.robot })
        .circle(64, 68, 44)
        .fill(0x2b2b33));
    const face = label(speech, 64, 68, 54);
    face.anchor.set(0.5);
    const who = label(speech, 128, 14, 18);
    who.tint = config.colors.robot;
    const said = label(speech, 128, 46, 18);
    said.style.wordWrap = true;
    said.style.wordWrapWidth = talkWidth - 148;
    const gift = label(speech, 128, talkHeight - 30, 15);
    gift.tint = 0x7ee08a;
    const more = label(speech, talkWidth - 16, talkHeight - 28, 13);
    more.anchor.set(1, 0);
    more.tint = grey;

    let rank = null;   // the last one shown

    function drawTalk(talk, world) {
        const speaker = folkAt(world, talk.index);
        const last = talk.line === speaker.lines.length - 1;
        face.text = speaker.icon;
        who.text = speaker.name;
        said.text = speaker.lines[talk.line];
        gift.text = last ? giftWords(speaker.gift) : "";
        more.text = `${talk.line + 1}/${speaker.lines.length} · Enter: ${last ? "goodbye" : "go on"} · Esc: leave`;
    }

    // The pause menu, over a dimmed view.
    const pause = container(app.stage);
    const shade = new PIXI.Graphics()
        .rect(0, config.hudHeight, config.viewWidth, config.viewHeight)
        .fill({ color: 0x000000, alpha: 0.55 });
    pause.addChild(shade);
    const pauseWidth = 440;
    const pauseRow = 36;
    const pauseTop = 50;   // first row, inside the panel
    const pauseHeight = pauseTop + pauseRow * pauseRows.length + 36;
    const pausePanel = container(pause,
        (config.viewWidth - pauseWidth) / 2, config.hudHeight + (config.viewHeight - pauseHeight) / 2);
    const pauseHighlight = frame(pausePanel, pauseWidth, pauseHeight, pauseRow);
    const title = label(pausePanel, pauseWidth / 2, 12, 22);
    title.anchor.set(0.5, 0);
    title.text = "Paused";
    const notes = pauseRows.map((row, n) => {
        const y = pauseTop + n * pauseRow + 8;
        label(pausePanel, 18, y, 17).text = names[row];
        const note = label(pausePanel, pauseWidth - 18, y + 2, 13);
        note.anchor.set(1, 0);
        return note;
    });
    notes[pauseRows.indexOf("newWorld")].text = "map, money and upgrades are lost";
    const pauseKeys = label(pausePanel, pauseWidth / 2, pauseHeight - 24, 13);
    pauseKeys.anchor.set(0.5, 0);
    pauseKeys.tint = grey;
    pauseKeys.text = "Up/Down: choose · Enter: select · Esc: continue";

    function drawBar(robot) {
        const { maxHull, cargoSize } = stats(robot);
        money.text = `Money ${robot.money}`;
        const share = Math.min(1, Math.max(0, robot.hull / maxHull));
        gaugeFill.scale.x = share;
        gaugeFill.tint = share <= lowHull ? red : green;
        hull.text = `${robot.hull}/${maxHull}`;
        lives.text = `Lives ${robot.lives}`;
        cargo.text = `Cargo ${robot.cargo.length}/${cargoSize}`;
        const blink = robot.flashMs > 0 && Math.floor(performance.now() / 150) % 2 === 0;
        cargo.tint = blink ? red : white;
        kits.text = `Kits ${robot.items.kit}`;
        charges.text = `Charges ${robot.items.charge}`;
        laid.text = `Ladders ${robot.items.ladder} · Plateaus ${robot.items.plateau}`
            + ` · Teleporters ${robot.items.teleporter}`;
        depth.text = `Depth ${robot.row} · Record ${robot.record}`;
        laid.text += ` · Curios ${robot.found.length} · Met ${robot.met.length}`
            + ` · ${RANKS[rankOf(robot)].name}`;
        // What is left of the things with a limited number of uses.
        const { jetUses, gripUses, laserShots } = stats(robot);
        const left = (most, used) => most === Infinity ? "∞" : Math.max(0, most - used);
        charged.text = [
            jetUses && `Jetpack ${left(jetUses, robot.jetUsed)}`,
            gripUses && `Claws ${left(gripUses, robot.gripUsed)}`,
            laserShots && `Laser ${left(laserShots, robot.laserUsed)}`
        ].filter(Boolean).join(" · ");
    }

    function drawBase(robot, { rows, choice }) {
        baseHighlight.position.y = rowY(choice);
        rows.forEach((row, n) => {
            const { line, texts } = baseTexts.get(row);
            line.position.y = rowY(n);
            const { level, effect, price, open } = describe(robot, row);
            texts.level.text = level;
            texts.effect.text = effect;
            texts.price.text = String(price);
            for (const text of Object.values(texts)) text.tint = open ? white : grey;
        });
    }

    function drawPause(robot, choice) {
        pauseHighlight.position.y = pauseTop + choice * pauseRow;
        notes[pauseRows.indexOf("rescue")].text = `fee ${rescueFee(robot)}, the cargo is lost`;
    }

    // The words for an event worth telling, or nothing.
    function words(event) {
        switch (event.type) {
            case "zone": {
                const { note } = config.zones.find(zone => zone.name === event.name) ?? {};
                const title = event.bonus ? `${event.name}: bonus ${event.bonus}` : event.name;
                return note ? `${title}\n${note}` : title;
            }
            case "station":
                return "Lift station: recharged. E rides up to the base, and E there rides back";
            case "rescued":
                return `${event.wrecked ? "Wrecked! " : ""}Rescued for ${event.fee}. The cargo is lost.`;
            case "buried":
                return "Buried! Hit any key to dig yourself out";
            case "wrecked":
                return "Wrecked!";
            case "spent":
                return `No ${event.tool === "claws" ? "claw grips" : "jetpack bursts"} left! Recharge at the base`;
            case "exploded":
                return event.cause === "oil" ? "The petroleum is on fire!" : undefined;
            case "tooFar":
                return `Too far: the two ends must be within ${config.items.teleporter.range} cells`;
            case "found": {
                const { name, value, note } = FINDS[event.id - 1];
                return `${name}: +${value}\n${note}`;
            }
            case "blocked":
                return `Obsidian needs drill level ${config.obsidianDrillLevel}`;
        }
    }

    return {
        draw(robot, menu, talk, world) {
            drawBar(robot);
            const reached = rankOf(robot);
            if (rank !== null && reached > rank) {
                message.text = `Your robot is now ${/^[AEIOU]/.test(RANKS[reached].name) ? "an" : "a"} ${RANKS[reached].name}!`;
                messageEnd = performance.now() + messageMs;
            }
            rank = reached;
            speech.visible = Boolean(talk) && talking(talk);
            if (speech.visible) drawTalk(talk, world);
            hint.visible = canShop(robot) && !menu.open;

            basePanel.visible = menu.open === "base";
            if (basePanel.visible) drawBase(robot, menu);
            pause.visible = menu.open === "pause";
            if (pause.visible) drawPause(robot, menu.choice);

            const left = messageEnd - performance.now();
            message.visible = left > 0 && !speech.visible;
            message.alpha = Math.min(1, Math.max(0, left / fadeMs));
        },
        // The name of a place just walked into.
        announce(text) {
            message.text = text;
            messageEnd = performance.now() + messageMs;
        },
        // What just happened, as robot.js tells it. The latest message replaces the one before.
        notify(event) {
            const text = words(event);
            if (!text) return;
            message.text = text;
            messageEnd = performance.now() + messageMs;
        }
    };
}
