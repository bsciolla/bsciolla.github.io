// The top bar and the upgrade panel. PixiJS comes from the page as the global PIXI. Nothing here
// touches it until createHud runs.
import { config } from "./config.js";
import { stats } from "./robot.js";
import { canShop, tracks, upgradeCost } from "./shop.js";

const names = { motors: "Motors", drill: "Drill", cargo: "Cargo" };
const units = { motors: "ms/cell", drill: "ms/hit", cargo: "gems" };

const white = 0xffffff;
const grey = 0x888888;
const red = 0xff4444;

const panelWidth = 480;
const rowHeight = 30;
const firstRow = 10;   // inside the panel
const panelHeight = firstRow * 2 + rowHeight * tracks.length + 24;

export function createHud(app) {
    function label(parent, x, y, fontSize = 18) {
        const text = new PIXI.Text({ text: "", style: { fill: white, fontSize, fontFamily: "sans-serif" } });
        text.position.set(x, y);
        parent.addChild(text);
        return text;
    }

    const bar = new PIXI.Graphics()
        .rect(0, 0, config.viewWidth, config.hudHeight)
        .fill(config.colors.hud);
    app.stage.addChild(bar);
    const money = label(app.stage, 12, 5);
    const cargo = label(app.stage, 140, 5);
    const depth = label(app.stage, 260, 5);

    // Prices and keys, in the bar so that they hide nothing of the view.
    const offer = label(app.stage, config.viewWidth - 12, 7, 14);
    offer.anchor.set(1, 0);

    // Under the first row of the view, where the robot is while at the base.
    const panel = new PIXI.Container();
    panel.position.set((config.viewWidth - panelWidth) / 2, config.hudHeight + config.cellSize + 8);
    app.stage.addChild(panel);
    const back = new PIXI.Graphics()
        .roundRect(0, 0, panelWidth, panelHeight, 8)
        .fill({ color: config.colors.hud, alpha: 0.92 })
        .stroke({ width: 2, color: config.colors.base });
    const highlight = new PIXI.Graphics()
        .rect(6, 0, panelWidth - 12, rowHeight)
        .fill(config.colors.base);
    panel.addChild(back, highlight);

    const rows = tracks.map((track, n) => {
        const y = firstRow + n * rowHeight + 5;
        const row = {
            name: label(panel, 18, y, 16),
            level: label(panel, 100, y, 16),
            value: label(panel, 200, y, 16),
            price: label(panel, panelWidth - 18, y, 16)
        };
        row.name.text = names[track];
        row.price.anchor.set(1, 0);
        return row;
    });
    const hint = label(panel, panelWidth / 2, firstRow + rowHeight * tracks.length + 8, 13);
    hint.anchor.set(0.5, 0);
    hint.tint = grey;
    hint.text = "Up/Down: choose · Enter: buy · Esc: close";

    function price(robot, track) {
        return upgradeCost(robot, track) ?? "max";
    }

    function drawPanel(robot, shop) {
        highlight.position.y = firstRow + shop.choice * rowHeight;
        tracks.forEach((track, n) => {
            const row = rows[n];
            const level = robot.upgrades[track];
            const values = config.upgrades[track];
            const cost = upgradeCost(robot, track);
            row.level.text = `level ${level}/${values.length - 1}`;
            row.value.text = cost === null
                ? `${values[level]} ${units[track]}`
                : `${values[level]} → ${values[level + 1]} ${units[track]}`;
            row.price.text = String(price(robot, track));
            row.price.tint = cost !== null && robot.money < cost ? grey : white;
        });
    }

    return {
        draw(robot, shop) {
            money.text = `Money ${robot.money}`;
            cargo.text = `Cargo ${robot.cargo.length}/${stats(robot).cargoSize}`;
            depth.text = `Depth ${robot.row}`;
            const blink = robot.flashMs > 0 && Math.floor(performance.now() / 150) % 2 === 0;
            cargo.tint = blink ? red : white;

            offer.visible = canShop(robot) && !shop.open;
            if (offer.visible) {
                const prices = tracks.map((track, n) => `${n + 1} ${names[track]} ${price(robot, track)}`);
                offer.text = [...prices, "Enter: menu"].join("  ·  ");
            }

            panel.visible = shop.open;
            if (shop.open) drawPanel(robot, shop);
        }
    };
}
