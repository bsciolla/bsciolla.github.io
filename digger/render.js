// PixiJS comes from the page as the global PIXI. Nothing here touches it until createRenderer runs.
import { config } from "./config.js";
import { cellMs } from "./hazards.js";
import { EMPTY, FLOOR, LADDER, OIL, PLATEAU, ROCK, SAND, SLUMP, WATER, cellIndex, isGranular, damage, isInside, isSolid, liftNear } from "./world.js";
import { isRevealed, isVisible } from "./fog.js";
import { position, teleportReach, stats, touches } from "./robot.js";
import { segments } from "./critters.js";
import { drawBehind, drawFront, drawUnder, drillTints, lookOf, RANKS } from "./look.js";
import { FINDS } from "./finds.js";
import { FOLK } from "./folk.js";
import { blowApart, flightMs, poseAt } from "./shards.js";

const towards = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] };
const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // top, right, bottom, left: a quarter turn apart

const crackAt = [0.4, 0.75];   // damage at which the second and third crack stages show
const dimAlpha = 0.55;         // darkness over revealed cells that are out of sight,
const dimTint = 0x737373;      // and the same as a tint
const frontWaterAlpha = 0.35;  // second coat of water, drawn over the robot
const skyRows = 8;             // above the map, more than the highest jump
const shakeMs = 140;           // after a drill hit
const blastMs = 320;           // the flash of an explosion
const shardFadeMs = 300;       // the end of a shard's flight, spent vanishing
const mostBursts = 30;         // blocks in pieces at the same time
const hurtMs = 400;            // the red flash after a blow
const irisMs = { close: 550, hold: 700, shut: 200, open: 160 };   // the blackout when a tool gives out
const irisHole = 1.7;          // cells, the circle left round the robot while it is held
const heatMs = 400;            // how long one burn keeps the gentle pulse going

// Left (or top) edge of the view in world pixels: centred on the focus, kept inside the map.
export function cameraOffset(focus, viewSize, worldSize) {
    return Math.min(Math.max(focus - viewSize / 2, 0), worldSize - viewSize);
}

// The remainder, never negative.
const wrap = (value, count) => ((value % count) + count) % count;

// Which of a rock's drawings a cell uses: scattered, but the same on every visit.
function variant(column, row) {
    let hash = Math.imul(column, 0x27d4eb2d) ^ Math.imul(row + 1, 0x165667b1);
    hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
    return (hash ^ (hash >>> 13)) >>> 0;
}

// digger/assets/{name}.svg as a texture at twice its size, or null so that a flat colour stands in.
async function loadDrawing(name, width = config.cellSize, height = config.cellSize) {
    const src = new URL(`./assets/${name}.svg`, import.meta.url).href;
    try {
        return await PIXI.Assets.load({ src, data: { resolution: 2, width, height } }) ?? null;
    } catch (error) {
        console.warn(`Could not load ${name}.svg`, error);
        return null;
    }
}

async function loadArt() {
    const baseWidth = (config.baseLastColumn - config.baseFirstColumn + 1) * config.cellSize;
    const variants = (name, count = 3) => Promise.all(Array.from({ length: count }, (_, n) => loadDrawing(`${name}-${n + 1}`)));
    const [rocks, gems, cracks, body, drill, base, sand, water, charge] = await Promise.all([
        Promise.all(config.rocks.map(rock => variants(`rock-${rock.key}`, rock.drawings))),
        Promise.all(config.gems.map(gem => loadDrawing(`gem-${gem.key}`))),
        variants("crack"),
        loadDrawing("robot-body"),
        loadDrawing("robot-drill"),
        loadDrawing("base", baseWidth),
        loadDrawing("sand"),
        loadDrawing("water"),
        loadDrawing("charge")
    ]);
    const coats = await Promise.all(RANKS.slice(1).map((_, n) => loadDrawing(`robot-body-${n + 1}`)));
    return { rocks, gems, cracks, body, coats: [body, ...coats], drill, base, sand, water, charge };
}

// Shows a drawing at the given size, or a flat colour where there is none.
function paint(sprite, texture, color, width, height = width) {
    sprite.texture = texture ?? PIXI.Texture.WHITE;
    sprite.tint = texture ? 0xffffff : color;
    sprite.setSize(width, height);
}

// A texture painted in code.
function canvasTexture(width, height, draw) {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    draw(canvas.getContext("2d"));
    return PIXI.Texture.from(canvas);
}

// What is lost when it runs dry, as it drifts off the robot.
function jetpackMark(pen) {
    pen.lineWidth = 3;
    pen.strokeStyle = "#1d1915";
    for (const x of [8, 26]) {
        pen.fillStyle = "#4fd1ff";
        pen.beginPath();
        pen.roundRect(x, 6, 14, 28, 7);
        pen.fill();
        pen.stroke();
        pen.fillStyle = "#77716a";
        pen.fillRect(x + 3, 34, 8, 8);
        pen.strokeRect(x + 3, 34, 8, 8);
    }
    pen.fillRect(20, 16, 8, 6);
}

function clawMark(pen) {
    pen.lineCap = "round";
    for (const [width, color] of [[9, "#1d1915"], [5, "#ffa53a"]]) {
        pen.lineWidth = width;
        pen.strokeStyle = color;
        for (const x of [10, 24, 38]) {
            pen.beginPath();
            pen.moveTo(24, 40);
            pen.quadraticCurveTo(x, 26, x, 14);
            pen.lineTo(x + 5, 8);
            pen.stroke();
        }
    }
}

// Petroleum: near black, with the colours that swim on it.
function oilMark(pen) {
    pen.fillStyle = "#17100c";
    pen.fillRect(0, 0, 48, 48);
    for (const [color, y] of [["#6b3f8f", 9], ["#2f7d7a", 22], ["#a86b1d", 36]]) {
        trace(pen, color, 2, [0, y], [12, y + 4], [24, y], [36, y - 4], [48, y]);
    }
    pen.fillStyle = "#d9c7a0";
    for (const [x, y] of [[11, 17], [34, 30], [27, 43]]) disc(pen, x, y, 1.5);
}

// What can come down by itself: hazard chevrons along its foot, and a gap round it where it has
// come away from its neighbours.
// Fractured rock: clean breaks right across the block, pale on one lip so that they show on dark
// and light alike. Three stages, more and wider as the stress grows.
function fractureMark(stage) {
    const breaks = [
        [[0, 13], [11, 17], [17, 12], [29, 21], [36, 18], [48, 25]],
        [[29, 21], [25, 30], [31, 36], [27, 48]],
        [[17, 12], [20, 0]], [[25, 30], [13, 33], [8, 42], [0, 40]], [[36, 18], [40, 7], [48, 4]]
    ];
    const shown = breaks.slice(0, [2, 3, 5][stage]);
    return pen => {
        for (const points of shown) trace(pen, "#ffe9c2", 2 + stage * 0.5, ...points.map(([x, y]) => [x + 1.5, y + 1.5]));
        for (const points of shown) trace(pen, "#120b06", 2.2 + stage * 0.7, ...points);
    };
}

// A strip fading from dark to clear: the shadow that rock casts into a tunnel.
function shadowTexture() {
    return canvasTexture(4, 16, pen => {
        const gradient = pen.createLinearGradient(0, 0, 0, 16);
        gradient.addColorStop(0, "rgba(0, 0, 0, 0.6)");
        gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
        pen.fillStyle = gradient;
        pen.fillRect(0, 0, 4, 16);
    });
}

// A round light fading out to nothing, to be tinted: glows and dust.
function dotTexture() {
    return canvasTexture(64, 64, pen => {
        const gradient = pen.createRadialGradient(32, 32, 0, 32, 32, 32);
        gradient.addColorStop(0, "rgba(255, 255, 255, 1)");
        gradient.addColorStop(0.5, "rgba(255, 255, 255, 0.6)");
        gradient.addColorStop(1, "rgba(255, 255, 255, 0)");
        pen.fillStyle = gradient;
        pen.fillRect(0, 0, 64, 64);
    });
}

// Red, thickest round the edges, so that the robot can still be seen through it.
function veilTexture() {
    return canvasTexture(80, 60, pen => {
        const gradient = pen.createRadialGradient(40, 30, 0, 40, 30, 50);
        gradient.addColorStop(0, "rgba(220, 20, 20, 0.25)");
        gradient.addColorStop(1, "rgba(220, 20, 20, 1)");
        pen.fillStyle = gradient;
        pen.fillRect(0, 0, 80, 60);
    });
}

function trace(pen, color, width, ...points) {
    pen.strokeStyle = color;
    pen.lineWidth = width;
    pen.beginPath();
    for (const [x, y] of points) pen.lineTo(x, y);
    pen.stroke();
}

function disc(pen, x, y, radius) {
    pen.beginPath();
    pen.arc(x, y, radius, 0, Math.PI * 2);
    pen.fill();
}

// What tells apart, while a drawing is missing, the things that must not be mistaken. In 48ths of
// a cell.
const marks = {
    rubble(pen) {
        pen.fillStyle = "#3a312a";   // the gaps between loose cobbles
        pen.fillRect(0, 0, 48, 48);
        pen.fillStyle = "#a89685";
        pen.strokeStyle = "#1c1713";
        pen.lineWidth = 2;
        for (const [x, y, radius] of [[12, 12, 11], [35, 11, 10], [24, 28, 10], [9, 37, 9], [39, 34, 9], [24, 43, 4]]) {
            disc(pen, x, y, radius);
            pen.stroke();
        }
    },
    ice(pen) {
        trace(pen, "#ffffff", 5, [7, 23], [23, 7]);
        trace(pen, "#ffffff", 2, [11, 33], [33, 11]);
        trace(pen, "#ffffff", 3, [27, 42], [42, 27]);
        trace(pen, "#5fa8cf", 3, [1, 1], [47, 1], [47, 47], [1, 47], [1, 1]);
    },
    gas(pen) {
        trace(pen, "#e8d44a", 3, [0, 14], [13, 19], [22, 11], [34, 17], [48, 10]);
        trace(pen, "#e8d44a", 3, [0, 37], [11, 31], [25, 39], [36, 30], [48, 35]);
        trace(pen, "#e8d44a", 2, [22, 11], [27, 25], [25, 39]);
    },
    hot(pen) {
        for (const [color, width] of [["#ff5a1f", 5], ["#ffd25a", 2]]) {
            trace(pen, color, width, [4, 7], [17, 18], [14, 31], [27, 40], [29, 48]);
            trace(pen, color, width, [17, 18], [32, 13], [45, 22]);
            trace(pen, color, width, [27, 40], [41, 33]);
        }
    },
    obsidian(pen) {
        trace(pen, "#8a66b8", 2, [1, 1], [47, 1], [47, 47], [1, 47], [1, 1]);
        trace(pen, "#8a66b8", 2, [1, 30], [20, 22], [30, 1]);
        trace(pen, "#8a66b8", 2, [20, 22], [47, 28]);
        trace(pen, "#c9a6f0", 3, [8, 12], [18, 6]);
        trace(pen, "#c9a6f0", 3, [30, 39], [40, 34]);
    },
    charge(pen) {
        pen.fillStyle = "#d63a2f";
        for (const x of [12, 21, 30]) pen.fillRect(x, 20, 7, 24);   // three sticks,
        pen.fillStyle = "#222222";
        pen.fillRect(10, 29, 29, 5);                                // taped together
        trace(pen, "#f1f5f9", 2, [24, 20], [25, 13], [33, 11]);
        pen.fillStyle = "#ffd25a";
        disc(pen, 34, 11, 3);
    }
};

// What the player lays, painted in code, in 48ths of a cell.
function builtTexture(mark) {
    const edge = config.cellSize * 2;
    return canvasTexture(edge, edge, pen => {
        pen.scale(edge / 48, edge / 48);
        mark(pen);
    });
}

function ladderMark(pen) {
    for (const y of [6, 18, 30, 42]) trace(pen, "#b9853f", 3, [13, y], [35, y]);
    for (const x of [13, 35]) trace(pen, "#d9a55a", 4, [x, 0], [x, 48]);
}

function plateauMark(pen) {
    pen.fillStyle = "#2a9d8f";
    pen.fillRect(0, 41, 48, 7);
    trace(pen, "#8ee0d4", 2, [0, 42], [48, 42]);
    trace(pen, "#14524a", 2, [24, 43], [24, 48]);
}

// The posts a plateau puts up against a ceiling.
function propMark(pen) {
    for (const x of [7, 41]) trace(pen, "#8a5a2b", 5, [x, 0], [x, 42]);
    trace(pen, "#b9853f", 4, [3, 2], [45, 2]);
    trace(pen, "#6d451f", 3, [7, 16], [18, 3]);
    trace(pen, "#6d451f", 3, [41, 16], [30, 3]);
}

// A cell-sized stand-in with those marks, over a flat colour if one is given; null without marks.
function standIn(key, color) {
    if (!marks[key]) return null;
    const edge = config.cellSize * 2;
    return canvasTexture(edge, edge, pen => {
        pen.scale(edge / 48, edge / 48);
        if (color !== undefined) {
            pen.fillStyle = `#${color.toString(16).padStart(6, "0")}`;
            pen.fillRect(0, 0, 48, 48);
        }
        marks[key](pen);
    });
}

// Sprites for what comes and goes, handed out afresh every frame.
function spritePool(setUp) {
    const layer = new PIXI.Container();
    let used = 0;
    return {
        layer,
        take() {
            let sprite = layer.children[used];
            if (!sprite) {
                sprite = layer.addChild(new PIXI.Sprite());
                setUp(sprite);
            }
            used++;
            sprite.visible = true;
            return sprite;
        },
        // Hides those not taken this frame.
        finish() {
            for (let i = used; i < layer.children.length; i++) layer.children[i].visible = false;
            used = 0;
        }
    };
}

export async function createRenderer(parent, world) {
    const size = config.cellSize;
    const worldWidth = world.columns * size;
    const worldHeight = world.rows * size;
    const app = new PIXI.Application();
    await app.init({
        width: config.viewWidth,
        height: config.hudHeight + config.viewHeight,   // text line above the view
        background: config.colors.tunnel,
        antialias: false,
        autoStart: false   // main.js runs the frames
    });
    const art = await loadArt();
    const standIns = config.rocks.map(rock => standIn(rock.key, rock.color));
    const chargeArt = art.charge ?? standIn("charge");
    const dot = dotTexture();
    const lost = { jetpack: canvasTexture(48, 48, jetpackMark), claws: canvasTexture(48, 48, clawMark) };
    const ladderArt = builtTexture(ladderMark);
    const plateauArt = builtTexture(plateauMark);
    const propArt = builtTexture(propMark);
    const oilArt = builtTexture(oilMark);
    const fractureArt = [0, 1, 2].map(stage => builtTexture(fractureMark(stage)));
    const pads = new PIXI.Graphics();    // teleporter ends
    const beams = new PIXI.Graphics();   // laser shots
    let shots = [];
    parent.appendChild(app.canvas);

    // Back to front: the cells, the base, the shards of broken blocks, the robot, falling rubble, charges, the water over all
    // of those, then lights and flying bits.
    // Lift stations: a platform with a post at each end, seen once the fog has let go of it.
    const stations = config.lifts.map(row => {
        const node = new PIXI.Graphics();
        const width = (config.baseLastColumn - config.baseFirstColumn + 1) * size;
        node.rect(0, size - 9, width, 9).fill(config.colors.base).stroke({ width: 2, color: config.colors.outline });
        for (const x of [3, width - 9]) {
            node.rect(x, 4, 6, size - 13).fill(config.colors.base);
            node.circle(x + 3, 6, 5).fill(0xffe066);
        }
        node.position.set(config.baseFirstColumn * size, row * size);
        node.visible = false;
        return { node, index: cellIndex(world, config.baseFirstColumn + 1, row) };
    });

    // Beside the robot, towards the station at about its depth.
    const pointer = new PIXI.Graphics().poly([16, 0, -6, -12, -1, 0, -6, 12]).fill(0xffe066)
        .stroke({ width: 2, color: config.colors.outline });

    const scene = new PIXI.Container();
    const ground = new PIXI.Container();
    const base = new PIXI.Sprite();
    const things = new PIXI.Container();   // curios and people
    const debris = new PIXI.Container();
    const robotNode = new PIXI.Container();
    const rubble = spritePool(sprite => sprite.anchor.set(0.5));
    const charges = spritePool(sprite => sprite.anchor.set(0.5));
    const wading = new PIXI.Container();
    const lights = spritePool(sprite => {
        sprite.anchor.set(0.5);
        sprite.blendMode = "add";
    });
    const effects = new PIXI.Container();
    const beasts = new PIXI.Graphics();
    const sky = new PIXI.Sprite();
    paint(sky, null, config.colors.sky, worldWidth, skyRows * size);
    sky.position.set(0, -skyRows * size);
    scene.addChild(sky, ground, base, ...stations.map(station => station.node), pads, things, debris, robotNode, beasts, rubble.layer, charges.layer, wading, lights.layer, beams, effects, pointer);
    app.stage.addChild(scene);   // the top bar, added later, covers what scrolls up behind it

    // Over the view when the robot is hurt.
    const veil = new PIXI.Sprite();
    paint(veil, veilTexture(), 0xffffff, config.viewWidth, config.viewHeight);
    veil.position.set(0, config.hudHeight);
    veil.visible = false;
    app.stage.addChild(veil);

    // Black all round a circle on the robot, which closes in and then springs open.
    const iris = new PIXI.Graphics();
    let irisTime = null;    // ms since a tool gave out, or null
    let irisTool = null;
    app.stage.addChild(iris);

    function drawIris(ms) {
        iris.clear();
        if (irisTime === null) return;
        irisTime += ms;
        const { close, hold, shut, open } = irisMs;
        const { viewWidth: width, viewHeight: height, hudHeight } = config;
        const x = scene.position.x + robotAt.x;
        const y = scene.position.y + robotAt.y;
        const full = Math.hypot(Math.max(x, width - x), Math.max(y - hudHeight, height + hudHeight - y));
        const small = irisHole * size;
        const ease = t => t * t * (3 - 2 * t);
        let t = irisTime;
        let radius;
        if (t < close) radius = full + (small - full) * ease(t / close);
        else if ((t -= close) < hold) radius = small + Math.sin(t * 0.03) * 3;
        else if ((t -= hold) < shut) radius = small * (1 - ease(t / shut));
        else if ((t -= shut) < open) radius = full * ease(t / open);
        else {
            irisTime = null;
            return;
        }
        // The tool that is lost, once the circle has closed round the robot.
        if (irisTool && irisTime >= close) {
            giveOut(irisTool);
            irisTool = null;
        }
        iris.rect(0, hudHeight, width, height).fill(0x000000);
        if (radius >= 1) iris.circle(x, y, radius).cut();
    }

    paint(base, art.base, config.colors.base,
        (config.baseLastColumn - config.baseFirstColumn + 1) * size, size);
    base.position.set(config.baseFirstColumn * size, 0);

    // Seen from the side: the body stays upright, mirrored to face left, and only the drill turns.
    const body = new PIXI.Sprite();
    const drill = new PIXI.Sprite();
    body.anchor.set(0.5);
    drill.anchor.set(0.5);
    paint(body, art.body, config.colors.robot, art.body ? size : size * 0.72);
    paint(drill, art.drill, config.colors.drill, art.drill ? size : size * 0.25);
    const bodyScale = body.scale.x;
    const drillScale = drill.scale.x;
    const drillRest = art.drill ? 0 : size * 0.375;
    let mirrored = false;

    // What has been fitted to it, drawn behind the body, under it (so that it stands on the floor of
    // its cell) and on top. look.js says what goes where.
    const behind = new PIXI.Graphics();
    const under = new PIXI.Graphics();
    const front = new PIXI.Graphics();
    let lookDrawn = "";
    let rankDrawn = null;
    let barLift = 0;   // the gauges make room for a hat or a flag

    // Two clamps reaching to the wall on the left, and two to the one on the right.
    const grips = [-1, 1].map(side => {
        const grip = new PIXI.Graphics();
        for (const [width, color] of [[7, config.colors.outline], [3, 0xffa53a]]) {
            for (const y of [-13, 13]) grip.moveTo(9, y).lineTo(17, y).moveTo(17, y - 5).lineTo(17, y + 5);
            grip.stroke({ width, color, cap: "round" });
        }
        grip.scale.set(side * size / 48, size / 48);
        grip.visible = false;
        return grip;
    });
    // The earth it is stuck under, and the thrust left while some has been used.
    const mound = new PIXI.Sprite();
    mound.anchor.set(0.5);
    const jetBar = new PIXI.Graphics().rect(0, 0, size * 0.7, 4).fill(0xffffff);
    jetBar.position.set(-size * 0.35, -size * 0.68);
    const gripBar = new PIXI.Graphics().rect(0, 0, size * 0.7, 4).fill(0xffffff);
    gripBar.position.set(-size * 0.35, -size * 0.56);
    robotNode.addChild(behind, under, body, drill, front, ...grips, mound, jetBar, gripBar);

    // Only enough cells to cover the view; they are moved and repainted as the camera travels.
    const columnsShown = Math.ceil(config.viewWidth / size) + 1;
    const rowsShown = Math.ceil(config.viewHeight / size) + 1;
    const shadowArt = shadowTexture();
    const cells = [];
    for (let i = 0; i < columnsShown * rowsShown; i++) {
        const root = new PIXI.Container();
        const block = new PIXI.Sprite();
        const shadows = sides.map(([dx, dy], turn) => {
            const shadow = new PIXI.Sprite(shadowArt);
            shadow.anchor.set(0.5, 0);
            shadow.position.set((1 + dx) * size / 2, (1 + dy) * size / 2);
            shadow.rotation = turn * Math.PI / 2;
            shadow.setSize(size, size * 0.3);
            return shadow;
        });
        const fluid = new PIXI.Sprite();
        const crack = new PIXI.Sprite();
        const split = new PIXI.Sprite();
        const ladder = new PIXI.Sprite(ladderArt);
        const plateau = new PIXI.Sprite(plateauArt);
        const prop = new PIXI.Sprite(propArt);
        ladder.setSize(size);
        plateau.setSize(size);
        prop.setSize(size);
        const shade = new PIXI.Sprite();
        paint(shade, null, 0x000000, size);
        const gem = new PIXI.Sprite();
        gem.anchor.set(0.5);
        gem.position.set(size / 2, size / 2);
        root.addChild(block, ...shadows, prop, ladder, plateau, fluid, split, crack, shade, gem);   // the gem stays bright in the dark
        ground.addChild(root);
        const water = new PIXI.Sprite();
        wading.addChild(water);
        cells.push({ seen: [], root, block, shadows, prop, ladder, plateau, fluid, split, crack, shade, gem, water });
    }

    // A gem at the given size; without its drawing, a small diamond of its colour.
    function paintGem(sprite, id, width) {
        const drawing = art.gems[id - 1];
        paint(sprite, drawing, config.gems[id - 1].color, drawing ? width : width / 3);
        sprite.rotation = drawing ? 0 : Math.PI / 4;
    }

    // The drawing of a rock. Rubble looks the same all the way down its column, so falling doesn't
    // change it.
    function rockArt(rock, column, row) {
        const drawings = art.rocks[rock - 1];
        return drawings[variant(column, [ROCK.rubble, ROCK.loose, ROCK.crumbly, ROCK.boulder].includes(rock) ? 0 : row) % drawings.length] ?? standIns[rock - 1];
    }

    const columnOf = index => index % world.columns;
    const rowOf = index => Math.floor(index / world.columns);
    const isKnown = index => isRevealed(world, columnOf(index), rowOf(index));

    const falling = new Set();   // cells whose rock is on its way down
    const shaking = new Map();   // cells whose rock is about to be: index to ms left
    let trembling = new Map();   // fractured cells just shaken

    // Whether the player can see that there is rock here.
    function showsRock(column, row) {
        if (!isInside(world, column, row) || !isRevealed(world, column, row)) return false;
        const index = cellIndex(world, column, row);
        return world.rock[index] !== EMPTY && !falling.has(index);
    }

    // Repaints a cell only if something it shows has changed since last time.
    function refreshCell(cell, column, row) {
        const now = appearance(column, row);
        if (now && now.every((value, n) => value === cell.seen[n])) return;
        cell.seen = now ?? [];
        drawCell(cell, column, row);
    }

    // Everything drawCell goes by, or null for a cell in motion, always repainted.
    function appearance(column, row) {
        if (!isInside(world, column, row)) return [column, row];
        const index = cellIndex(world, column, row);
        if (shaking.has(index) || trembling.has(index)) return null;
        let flags = isRevealed(world, column, row) | isVisible(world, column, row) << 1 | falling.has(index) << 2;
        sides.forEach(([dx, dy], n) => { flags |= showsRock(column + dx, row + dy) << (n + 3); });
        return [column, row, flags, world.rock[index], world.fluid[index], world.gem[index], world.hitsDone[index],
            world.built[index], world.crack[index]];
    }

    function drawCell(cell, column, row) {
        const inside = isInside(world, column, row);
        const index = cellIndex(world, column, row);
        const known = inside && isRevealed(world, column, row);
        // A falling rock is drawn on its own, part way down, which leaves its cell empty.
        const gone = falling.has(index);
        const rock = known && !gone ? world.rock[index] : EMPTY;
        const flow = known ? world.fluid[index] : 0;
        const seen = inside && isVisible(world, column, row);

        cell.root.visible = inside;
        cell.water.visible = flow === WATER || flow === OIL;
        if (!inside) return;

        let x = column * size;
        let y = row * size;
        const wait = known ? shaking.get(index) : undefined;
        if (wait !== undefined) {   // it rattles harder and harder before it goes
            const reach = 1.5 + 2 * (1 - Math.min(wait / config.rubble.shakeMs, 1));
            x += Math.sin(time * 0.09 + index) * reach;
            y += Math.sin(time * 0.13 + index) * reach / 2;
        }
        if (known && trembling.has(index)) {   // a shaken crack
            x += Math.sin(time * 0.2 + index) * 1.6;
            y += Math.cos(time * 0.17 + index);
        }
        cell.root.position.set(x, y);

        if (!known) paint(cell.block, null, config.colors.fog, size);
        else if (rock === FLOOR) paint(cell.block, null, config.colors.floor, size);
        else if (rock !== EMPTY) {
            paint(cell.block, rockArt(rock, column, row), config.rocks[rock - 1].color, size);
        } else paint(cell.block, null, row === 0 ? config.colors.sky : config.colors.tunnel, size);

        const hollow = known && rock === EMPTY && row > 0 && !isGranular(flow);
        cell.shadows.forEach((shadow, n) => {
            shadow.visible = hollow && showsRock(column + sides[n][0], row + sides[n][1]);
        });

        const built = known && rock === EMPTY && !isGranular(flow) ? world.built[index] : 0;
        cell.ladder.visible = (built & LADDER) !== 0;
        cell.plateau.visible = (built & PLATEAU) !== 0;
        cell.prop.visible = cell.plateau.visible && showsRock(column, row - 1);

        cell.fluid.visible = flow > 0;
        cell.fluid.alpha = flow === WATER && !art.water ? 0.7 : 1;
        if (flow === SAND) paint(cell.fluid, art.sand, config.colors.sand, size);
        if (flow === SLUMP) {
            paint(cell.fluid, rockArt(ROCK.clay, column, row), config.rocks[ROCK.clay - 1].color, size);
            cell.fluid.tint = art.rocks[ROCK.clay - 1][0] ? 0xece4e0 : cell.fluid.tint;   // barely paler than clay
        }
        if (flow === WATER || flow === OIL) {
            const liquid = flow === OIL ? oilArt : art.water;
            paint(cell.fluid, liquid, config.colors.water, size);
            paint(cell.water, liquid, config.colors.water, size);
            cell.water.position.set(column * size, row * size);
            cell.water.alpha = seen ? frontWaterAlpha : frontWaterAlpha / 2;
        }

        const wear = rock === EMPTY ? 0 : damage(world, index);
        const cracks = art.cracks[crackAt.filter(threshold => wear >= threshold).length];
        cell.crack.visible = wear > 0 && cracks !== null;
        if (cell.crack.visible) paint(cell.crack, cracks, 0xffffff, size);

        // A fracture shows before the drill has touched it, and widens as its stress grows.
        const stress = rock === EMPTY || rock === FLOOR ? 0 : world.crack[index];
        cell.split.visible = stress > 0;
        if (stress) {
            paint(cell.split, fractureArt[Math.floor((stress - 1) * 3 / config.tremor.breaks)], 0xffffff, size);
        }

        // One black sheet does both: a slight darkening of worn rock (more if there are no cracks
        // to show it) and the dimming of what is out of sight.
        const worn = wear * (cracks ? 0.25 : 0.7);
        const dim = known && !seen ? dimAlpha : 0;
        cell.shade.alpha = 1 - (1 - worn) * (1 - dim);
        cell.shade.visible = cell.shade.alpha > 0;

        const gem = known && !gone ? world.gem[index] : 0;
        cell.gem.visible = gem > 0;
        if (gem) {
            paintGem(cell.gem, gem, size);
            cell.gem.alpha = seen ? 1 : 0.8;
        }
    }

    // Chips, dust, sparks and washed gems, in world pixels. Their sprites are reused.
    const particles = [];
    const spare = [];
    let flashes = [];     // the lights of explosions
    let robotAt = null;   // where the robot was last drawn
    let shakeLeft = 0;
    let shakeTotal = 1;
    let shakeSize = 0;    // pixels
    let jitter = [0, 0];  // which way the view is thrown this frame, -1 to 1
    let hurtLeft = 0;
    let hurtPeak = 0;
    let heatLeft = 0;
    let time = 0;

    // Adds a sprite that flies off and fades; the caller paints it.
    function fling(x, y, motion) {
        const sprite = spare.pop() ?? effects.addChild(new PIXI.Sprite());
        sprite.anchor.set(0.5);
        sprite.position.set(x, y);
        sprite.rotation = 0;
        sprite.alpha = 1;
        sprite.blendMode = "normal";
        sprite.visible = true;
        particles.push({ sprite, age: 0, grow: 0, alpha: 1, ...motion });
        return sprite;
    }

    function drop(particle) {
        particle.sprite.visible = false;
        spare.push(particle.sprite);
    }

    function animate(ms) {
        for (let i = particles.length - 1; i >= 0; i--) {
            const particle = particles[i];
            const { sprite } = particle;
            particle.age += ms;
            if (particle.age >= particle.life) {
                drop(particle);
                particles.splice(i, 1);
                continue;
            }
            particle.vy += particle.gravity * ms;
            sprite.x += particle.vx * ms;
            sprite.y += particle.vy * ms;
            sprite.rotation += particle.spin * ms;
            const grown = 1 + particle.grow * ms;
            sprite.scale.set(sprite.scale.x * grown, sprite.scale.y * grown);
            sprite.alpha = particle.alpha * (1 - (particle.age / particle.life) ** 2);
        }
    }

    let bursts = [];               // blocks in pieces: { flight, meshes, age }
    const spareMeshes = [];
    const geometries = new Map();   // of each shard, made when first seen

    function geometryOf(shard) {
        if (!geometries.has(shard)) {
            const { corners, x, y } = shard;
            geometries.set(shard, new PIXI.MeshGeometry({
                positions: new Float32Array(corners.flat()),
                uvs: new Float32Array(corners.flatMap(([cx, cy]) => [cx + x, cy + y])),
                indices: new Uint32Array(corners.slice(2).flatMap((_, n) => [0, n + 1, n + 2]))
            }));
        }
        return geometries.get(shard);
    }

    // What shards bounce off: rock and sand, the sides and the bottom of the map, but not the sky.
    const stops = (column, row) => (isInside(world, column, row)
        ? isSolid(world, cellIndex(world, column, row))
        : row >= 0 || column < 0 || column >= world.columns);

    // Sends the block that was in a cell flying, in pieces of its own drawing.
    function breakUp({ index, material }, color) {
        const column = columnOf(index);
        const row = rowOf(index);
        const rock = config.rocks.findIndex(({ key }) => key === material) + 1;
        const texture = rock ? rockArt(rock, column, row) : art.sand;
        const flight = blowApart(column, row, stops);
        const meshes = flight.shards.map(shard => {
            const geometry = geometryOf(shard);
            const mesh = spareMeshes.pop() ?? debris.addChild(new PIXI.Mesh({ geometry, texture: PIXI.Texture.WHITE }));
            mesh.geometry = geometry;
            mesh.texture = texture ?? PIXI.Texture.WHITE;
            const light = Math.round(255 * (0.75 + Math.random() * 0.25));   // so that they stand apart
            mesh.tint = texture ? light * 0x10101 : color;
            mesh.visible = true;
            return mesh;
        });
        if (bursts.length >= mostBursts) clearBurst(bursts.shift());
        bursts.push({ flight, meshes, age: 0 });
    }

    function clearBurst({ meshes }) {
        for (const mesh of meshes) mesh.visible = false;
        spareMeshes.push(...meshes);
    }

    function drawShards(ms) {
        bursts = bursts.filter(burst => {
            burst.age += ms;
            if (burst.age < flightMs) return true;
            clearBurst(burst);
            return false;
        });
        for (const { flight, meshes, age } of bursts) {
            const left = Math.min((flightMs - age) / shardFadeMs, 1);
            meshes.forEach((mesh, n) => {
                const { x, y, angle } = poseAt(flight, n, age);
                mesh.position.set(x * size, y * size);
                mesh.rotation = angle;
                mesh.scale.set(size * (0.5 + left / 2));
                mesh.alpha = left;
            });
        }
    }

    function cellCentre(index) {
        return {
            x: (columnOf(index) + 0.5) * size,
            y: (rowOf(index) + 0.5) * size
        };
    }

    const shakeReach = () => shakeSize * shakeLeft / shakeTotal;

    // A weaker knock doesn't cut short a stronger shake still going on.
    function shake(pixels, ms = shakeMs) {
        shakeSize = Math.max(pixels, shakeReach());
        shakeLeft = shakeTotal = Math.max(ms, shakeLeft);
    }

    // A chip thrown out from a point, that falls.
    function chip(x, y, color, speed, width) {
        const angle = Math.random() * Math.PI * 2;
        const pace = speed * (0.4 + Math.random() * 0.6);   // pixels per ms
        const sprite = fling(x + Math.cos(angle) * 6, y + Math.sin(angle) * 6, {
            vx: Math.cos(angle) * pace,
            vy: Math.sin(angle) * pace - 0.08,
            gravity: 0.0007,
            spin: (Math.random() - 0.5) * 0.03,
            life: 250 + Math.random() * 250
        });
        paint(sprite, null, color, width);
    }

    function burst(event) {
        const broke = event.type === "broke";
        // What an explosion breaks: fewer chips, and the shake is the explosion's.
        if (event.blast && !isKnown(event.index)) return;
        const color = config.rocks.find(rock => rock.key === event.material)?.color ?? config.colors.sand;
        let { x, y } = cellCentre(event.index);
        // A hit throws chips off the face being drilled, a break from the whole cell.
        if (!broke && robotAt) {
            x += (robotAt.x - x) * 0.4;
            y += (robotAt.y - y) * 0.4;
        }
        if (broke) breakUp(event, color);
        for (let i = 0; i < (event.blast ? 2 : broke ? 5 : 4); i++) {
            chip(x, y, color, broke ? 0.16 : 0.1, 3 + Math.random() * (broke ? 6 : 3));
        }
        if (!event.blast) shake(broke ? 5 : 2);
    }

    // An explosion: a great light, every cell it reached flashing and throwing chips.
    function blast(event) {
        const gas = event.cause === "gas";
        const glare = gas ? 0xdcf25a : 0xffb14a;
        const debris = gas ? [0xe8d44a, 0x8a9a4a, 0x4a5236] : [0xffa53a, 0xffd25a, 0x8a8a90];
        flashes.push({ index: event.index, texture: dot, color: glare, width: size * 4, age: 0 });
        for (const index of event.cells) {
            flashes.push({ index, texture: null, color: glare, width: size, age: 0 });
            if (!isKnown(index)) continue;
            const { x, y } = cellCentre(index);
            for (let i = 0; i < 3; i++) chip(x, y, debris[i], 0.28, 4 + Math.random() * 6);
        }
        shake(12, 380);
    }

    // The drill skidding off rock it can't cut.
    function sparks(event) {
        const cell = cellCentre(event.index);
        const from = robotAt ?? cell;
        const x = (cell.x + from.x) / 2;
        const y = (cell.y + from.y) / 2;
        const back = Math.atan2(from.y - cell.y, from.x - cell.x);
        for (let i = 0; i < 12; i++) {
            const angle = back + (Math.random() - 0.5) * 2.4;
            const pace = 0.12 + Math.random() * 0.18;
            const spark = fling(x, y, {
                vx: Math.cos(angle) * pace,
                vy: Math.sin(angle) * pace,
                gravity: 0.0006,
                spin: 0,
                life: 150 + Math.random() * 200
            });
            paint(spark, null, i % 3 ? 0xffd25a : 0xffffff, 8, 2);
            spark.rotation = angle;
            spark.blendMode = "add";
        }
        shake(2);
    }

    // Puffs spreading both ways from under the robot, more of them after a longer fall.
    function dust(event) {
        const { x, y } = cellCentre(event.index);
        for (let i = 0; i < Math.min(4 + event.cells * 2, 20); i++) {
            const side = i % 2 ? 1 : -1;
            const puff = fling(x + side * (8 + Math.random() * 8), y + size / 2 - 4, {
                vx: side * (0.02 + Math.random() * 0.08),
                vy: -Math.random() * 0.025,
                gravity: 0,
                spin: 0,
                grow: 0.0015,
                alpha: 0.8,
                life: 300 + Math.random() * 300
            });
            paint(puff, dot, 0xffffff, 8 + Math.random() * 8);
            puff.tint = 0xc9b59a;
        }
    }

    function adrift(x, y) {
        return fling(x, y, {
            vx: Math.random() < 0.5 ? -0.03 : 0.03,
            vy: -0.05,
            gravity: 0,
            spin: 0.002,
            life: 1000
        });
    }

    function drift(event) {
        const { x, y } = cellCentre(event.index);
        paintGem(adrift(x, y), event.gem, size * 0.6);
    }

    // The jetpack or the claws, gone the way of a washed gem.
    function giveOut(tool) {
        if (robotAt) paint(adrift(robotAt.x, robotAt.y), lost[tool], 0xffffff, size * 0.7);
    }

    // Burns come many times a second: they keep up one gentle pulse instead of flashing each time.
    function wound(event) {
        if (event.cause === "heat") {
            heatLeft = heatMs;
            shake(1.5, 120);
        } else {
            hurtLeft = hurtMs;
            hurtPeak = Math.min(0.9, 0.4 + event.amount / 100);
            shake(8, 280);
        }
    }

    // The robot is somewhere else now: nothing from down there goes with it.
    function settle(wrecked) {
        particles.forEach(drop);
        particles.length = 0;
        bursts.forEach(clearBurst);
        bursts = [];
        flashes = [];
        shakeLeft = 0;
        heatLeft = 0;
        hurtLeft = wrecked ? hurtMs : 0;   // the blow that wrecked it still shows
        hurtPeak = 0.8;
    }

    function light(index, texture, color, width, alpha) {
        const { x, y } = cellCentre(index);
        const sprite = lights.take();
        paint(sprite, texture, color, width);
        sprite.tint = color;
        sprite.position.set(x, y);
        sprite.alpha = alpha;
    }

    // Dust from shaken cracks over a gap, and wisps from water about to boil.
    function trickle(hazards, ms) {
        const chance = ms / 130;
        for (const index of hazards.trembling.keys()) {
            const below = index + world.columns;
            if (!isKnown(index) || world.rock[below] !== EMPTY || Math.random() >= chance) continue;
            const { x, y } = cellCentre(index);
            const grain = fling(x + (Math.random() - 0.5) * size * 0.8, y + size / 2, {
                vx: 0, vy: 0.02, gravity: 0.0006, spin: 0, life: 300 + Math.random() * 300
            });
            paint(grain, null, 0xc9b59a, 2 + Math.random() * 2);
        }
        for (const { index } of hazards.steaming) {
            if (isKnown(index) && Math.random() < chance * 2) puff(index, 1, 8);
        }
    }

    function puff(index, count, width) {
        const { x, y } = cellCentre(index);
        for (let i = 0; i < count; i++) {
            const cloud = fling(x + (Math.random() - 0.5) * size * 0.6, y, {
                vx: (Math.random() - 0.5) * 0.14, vy: -0.05 - Math.random() * 0.12, gravity: 0, spin: 0,
                grow: 0.002, alpha: 0.75, life: 400 + Math.random() * 400
            });
            paint(cloud, dot, 0xffffff, width + Math.random() * width);
        }
    }

    // What hazards.js has going on, and the flashes of what has gone off.
    function drawHazards(hazards, ms) {
        for (const { index, elapsed, way } of hazards.falling) {
            const rock = world.rock[index];
            // Shown too while it drops into view from the dark.
            if (rock === EMPTY || !isKnown(index) && !isKnown(index + world.columns)) continue;
            const column = columnOf(index);
            const row = rowOf(index);
            const moved = Math.min(elapsed / cellMs({ way }), 1);
            const x = (column + 0.5 + (way ? way * moved : 0)) * size;
            const y = (row + 0.5 + (way ? 0 : moved)) * size;
            const block = rubble.take();
            paint(block, rockArt(rock, column, row), config.rocks[rock - 1].color, size);
            block.rotation = way ? way * moved * Math.PI / 2 : 0;
            block.position.set(x, y);
            if (!isVisible(world, column, row)) block.tint = dimTint;
            if (world.crack[index]) {
                const over = rubble.take();
                paint(over, fractureArt[2], 0xffffff, size);
                over.rotation = 0;
                over.position.set(x, y);
            }
            if (world.gem[index]) {
                const gem = rubble.take();
                paintGem(gem, world.gem[index], size);
                gem.position.set(x, y);
            }
        }

        for (const { index, left } of hazards.charges) {
            if (!isKnown(index)) continue;
            const { x, y } = cellCentre(index);
            const sprite = charges.take();
            // Small and low in its cell, so that the robot can be seen behind it.
            paint(sprite, chargeArt, 0xffffff, size * 0.7);
            sprite.position.set(x, y + size * 0.15);
            // Blinks faster and faster as the fuse burns down.
            const burnt = 1 - Math.min(left / config.items.charge.fuseMs, 1);
            if (Math.floor(burnt * 4 + burnt * burnt * 16) % 2 === 0) light(index, dot, 0xff3020, size * 1.5, 0.9);
        }

        // Gas shale that is about to go off.
        for (const { index, left } of hazards.pending) {
            if (!isKnown(index)) continue;
            const due = 1 - Math.min(left / config.chainDelayMs, 1);
            light(index, dot, 0xd8ff3a, size * (1.5 + due), 0.55 + 0.35 * due + 0.1 * Math.sin(time * 0.06));
        }

        flashes = flashes.filter(flash => (flash.age += ms) < blastMs);
        for (const { index, texture, color, width, age } of flashes) {
            if (isKnown(index)) light(index, texture, color, width, 0.8 * (1 - age / blastMs));
        }

        rubble.finish();
        charges.finish();
        lights.finish();
    }

    // A ring for each teleporter end, a colour to each pair; one still waiting for its other end is
    // drawn thin.
    const padColors = [0x4fd1ff, 0xff7ad9, 0x8cff66, 0xffd25a];
    function drawPads() {
        pads.clear();
        world.portals.forEach(({ a, b }, n) => {
            for (const index of b === null ? [a] : [a, b]) {
                if (!isKnown(index)) continue;
                const { x, y } = cellCentre(index);
                const color = padColors[n % padColors.length];
                const pulse = 1 + Math.sin(time * 0.006 + n) * 0.08;
                for (const [wide, thick] of [[0.46, b === null ? 1.5 : 4], [0.26, 2]]) {
                    pads.ellipse(x, y + size * 0.1, size * wide * pulse, size * wide * 0.75 * pulse)
                        .stroke({ width: thick, color });
                }
            }
        });
    }

    const beamMs = 220;
    function drawBeams(ms) {
        beams.clear();
        shots = shots.filter(shot => (shot.age += ms) < beamMs);
        for (const { from, to, age } of shots) {
            const fade = 1 - age / beamMs;
            for (const [width, color] of [[9, 0xff2a2a], [3, 0xffffff]]) {
                beams.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ width: width * fade, color, alpha: fade });
            }
        }
    }

    // What the jetpack throws out.
    function flame(x, y) {
        const spark = fling(x + (Math.random() - 0.5) * 14, y + size * 0.45, {
            vx: (Math.random() - 0.5) * 0.06, vy: 0.15 + Math.random() * 0.12, gravity: 0, spin: 0, life: 180 + Math.random() * 160
        });
        paint(spark, dot, 0xffffff, 10 + Math.random() * 10);
        spark.tint = Math.random() < 0.5 ? 0xffa53a : 0xffe08a;
        spark.blendMode = "add";
    }

    // Redraws the fittings when they change, and throws sparks on reaching a new rank.
    function dress(robot, x, y) {
        const look = lookOf(robot);
        const key = Object.values(look).join(",");
        if (key === lookDrawn) return;
        lookDrawn = key;
        for (const [pen, draw] of [[behind, drawBehind], [under, drawUnder], [front, drawFront]]) {
            pen.clear();
            draw(pen, look);
        }
        const coat = art.coats[look.rank] ?? art.body;
        if (coat) body.texture = coat;
        if (art.drill) drill.tint = drillTints[look.drill] ?? 0xffffff;
        barLift = look.hat || look.flag ? size * 0.16 : 0;
        if (rankDrawn !== null && look.rank > rankDrawn) {
            for (let i = 0; i < 40; i++) chip(x, y, i % 2 ? 0xffd25a : 0xffffff, 0.25, 4 + Math.random() * 5);
            flashes.push({ index: cellIndex(world, robot.column, robot.row), texture: dot, color: 0xffd25a, width: size * 5, age: 0 });
        }
        rankDrawn = look.rank;
    }

    // Curios and people, one drawing each, kept once made. Returns the one to show.
    const figures = new Map();
    function figure(key, icon, fontSize) {
        let node = figures.get(key);
        if (!node) {
            node = things.addChild(new PIXI.Container());
            const glow = node.addChild(new PIXI.Sprite(dot));
            glow.anchor.set(0.5);
            glow.setSize(size * 1.1);
            glow.tint = key < 0 ? 0x8fd8ff : 0xffd25a;
            glow.blendMode = "add";
            const text = node.addChild(new PIXI.Text({ text: icon, style: { fontSize, fontFamily: "sans-serif", padding: 6 } }));
            text.anchor.set(0.5);
            if (key < 0) {   // someone with something to say
                const bubble = node.addChild(new PIXI.Text({ text: "\u{1F4AC}", style: { fontSize: size * 0.28, padding: 4 } }));
                bubble.anchor.set(0.5);
                bubble.position.set(size * 0.3, -size * 0.34);
            }
            figures.set(key, node);
        }
        node.visible = true;
        return node;
    }

    function drawThings(firstColumn, firstRow) {
        for (const node of figures.values()) node.visible = false;
        for (let row = firstRow; row < firstRow + rowsShown; row++) {
            for (let column = firstColumn; column < firstColumn + columnsShown; column++) {
                if (!isInside(world, column, row) || !isRevealed(world, column, row)) continue;
                const index = cellIndex(world, column, row);
                const found = world.find[index];
                const someone = world.folk[index];
                if (!found && !someone || falling.has(index)) continue;
                const solid = world.rock[index] !== EMPTY;
                if (someone && solid) continue;   // buried until dug out
                const node = someone
                    ? figure(-someone, FOLK[someone - 1].icon, size * 0.62)
                    : figure(found, FINDS[found - 1].icon, size * 0.48);
                const bob = Math.sin(time * 0.004 + index) * (someone ? 2 : 1);
                node.position.set((column + 0.5) * size, (row + (solid ? 0.5 : 0.6)) * size + bob);
                node.alpha = isVisible(world, column, row) ? 1 : 0.55;
                node.children[0].alpha = 0.22 + 0.12 * Math.sin(time * 0.005 + index);
            }
        }
    }

    // Over the robot while a teleporter waits for its second end: what laying it here would do.
    let reachNote = null;
    function drawReach(robot, x, y) {
        const reach = teleportReach(robot, world);
        if (!reach) {
            if (reachNote) reachNote.visible = false;
            return;
        }
        reachNote ??= scene.addChild(new PIXI.Text({
            text: "",
            style: { fontSize: 14, fontWeight: "bold", fontFamily: "sans-serif", fill: 0xffffff, stroke: { color: 0x000000, width: 4 }, padding: 4 }
        }));
        reachNote.anchor.set(0.5, 1);
        reachNote.visible = true;
        reachNote.text = reach.onEnd ? "T: pick it up again"
            : reach.replaces ? "! T: replaces the teleporter on this row" : `\u2713 T: second end here (${reach.rows} rows)`;
        reachNote.tint = reach.replaces && !reach.onEnd ? 0xffc14d : 0x7ee08a;
        reachNote.position.set(Math.min(Math.max(x, 140), worldWidth - 140), scene.position.y + y < config.hudHeight + 100 ? y + size * 1.35 : y - size * 0.95);
    }

    function drawRobot(robot, x, y, ms) {
        dress(robot, x, y);
        robotNode.position.set(x, y);
        // Facing up or down, it stays turned the way it last walked.
        if (robot.facing === "left") mirrored = true;
        else if (robot.facing === "right") mirrored = false;
        body.scale.x = mirrored ? -bodyScale : bodyScale;
        for (const pen of [behind, under, front]) pen.scale.set((mirrored ? -size : size) / 48, size / 48);
        jetBar.position.y = -size * 0.68 - barLift;
        gripBar.position.y = -size * 0.56 - barLift;

        const [dx, dy] = towards[robot.facing];
        const reach = drillRest + (robot.dig && !robot.dig.blocked ? Math.sin(time * 0.1) * 2 : 0);
        drill.position.set(dx * reach, dy * reach);
        drill.rotation = dy * Math.PI / 2;
        drill.scale.x = dx < 0 ? -drillScale : drillScale;   // mirrored, so that it stays lit from above

        mound.visible = robot.buriedMs > 0;
        if (mound.visible) {
            paint(mound, rockArt(ROCK.loose, robot.column, 0), config.rocks[ROCK.loose - 1].color, size, size * 0.6);
            mound.position.set(Math.sin(time * 0.05) * 1.5, size * 0.2);
        }
        const { jetTime, gripTime } = stats(robot);
        gripBar.visible = gripTime > 0 && robot.gripMs < gripTime;
        gripBar.scale.x = robot.gripMs / gripTime;
        gripBar.tint = 0xffa53a;
        jetBar.visible = jetTime > 0 && !robot.jetSpent && robot.jetMs < jetTime;
        jetBar.scale.x = robot.jetMs / jetTime;
        jetBar.tint = 0x4fd1ff;
        if (robot.jetting && ms > 0) flame(x, y);

        // Clamps show on each side that has a wall to hold.
        grips.forEach((grip, n) => {
            grip.visible = robot.sliding && touches(robot, world, n ? 1 : -1);
        });
    }

    // Worms, rodents and moles, as far as the cells they are in have been seen.
    const hides = { worm: 0xd98c8c, mouse: 0xa79a92, mole: 0x4a3b45, rockworm: 0x8c3b4a, gnawer: 0x6b5348, borer: 0x2f2530 };
    function drawCritters(critters) {
        beasts.clear();
        for (const critter of critters.list) {
            const { key, damage } = critter.kind;
            const parts = segments(critter).map(([x, y]) => [x * size, y * size]);
            const seen = critter.trail.map(([column, row]) => isRevealed(world, column, row));
            if (!seen.some(Boolean)) continue;
            const [hx, hy] = parts[0];
            const [dx, dy] = critter.way;
            const color = hides[key];
            const edge = { width: 2, color: config.colors.outline };
            const eye = damage ? 0xff3322 : 0x111111;
            // A point `along` the way it is heading and `aside` from it.
            const at = (along, aside) => [hx + dx * along - dy * aside, hy + dy * along + dx * aside];
            if (key === "worm" || key === "rockworm") {
                const thick = size * (damage ? 0.42 : 0.24);
                const body = parts.map(([x, y], i) => {
                    const wriggle = Math.sin(time * 0.012 + i * 1.4) * 3;
                    return [x - dy * wriggle, y + dx * wriggle, thick * (1 - i / (parts.length * 1.8))];
                });
                // All the outline first, then all the flesh over it, so that the rings join up.
                for (const [rim, fill] of [[3, config.colors.outline], [0, color]]) {
                    for (let i = body.length - 1; i >= 0; i--) {
                        if (!seen[i]) continue;
                        const [x, y, radius] = body[i];
                        beasts.circle(x, y, radius + rim).fill(fill);
                        if (i > 0 && seen[i - 1]) {
                            beasts.moveTo(x, y).lineTo(body[i - 1][0], body[i - 1][1])
                                .stroke({ width: (radius + rim) * 1.8, color: fill, cap: "round" });
                        }
                    }
                }
                body.forEach(([x, y, radius], i) => {   // its rings
                    if (i && seen[i]) beasts.circle(x, y, radius * 0.55).stroke({ width: 2, color: 0x000000, alpha: 0.25 });
                });
                if (damage) for (const side of [-1, 1]) beasts.poly([...at(thick - 4, side * 11), ...at(thick + 11, side * 4), ...at(thick - 2, side * 2)]).fill(0xf1e6cc).stroke(edge);
                for (const side of [-1, 1]) beasts.circle(...at(thick * 0.45, side * thick * 0.4), 2.5).fill(eye);
                continue;
            }
            if (!seen[0]) continue;
            const big = key === "borer" ? 1.35 : key === "gnawer" ? 1.1 : key === "mole" ? 0.95 : 0.7;
            const long = size * 0.42 * big;
            const wide = size * 0.3 * big;
            const scurry = Math.sin(time * 0.03) * 3;
            // Tail, feet, body, then the head.
            const tail = at(-long - size * 0.45, scurry * 2);
            beasts.moveTo(...at(-long, 0)).quadraticCurveTo(...at(-long - size * 0.25, -scurry * 2), ...tail)
                .stroke({ width: key === "mole" || key === "borer" ? 5 : 3, color: 0xc98d8d, cap: "round" });
            const claws = key === "mole" || key === "borer";
            for (const side of [-1, 1]) {
                for (const [along, lead] of [[long * 0.45, scurry], [-long * 0.55, -scurry]]) {
                    beasts.circle(...at(along + lead, side * wide), claws && along > 0 ? 6 * big : 3.5 * big)
                        .fill(claws && along > 0 ? 0xf0b0a0 : 0x8a6a62).stroke(edge);
                }
            }
            const outline = [];
            for (let n = 0; n < 16; n++) {
                const angle = n / 16 * Math.PI * 2;
                outline.push(...at(Math.cos(angle) * long, Math.sin(angle) * wide));
            }
            beasts.poly(outline).fill(color).stroke(edge);
            beasts.circle(...at(long, 0), wide * 0.55).fill(color).stroke(edge);
            beasts.circle(...at(long + wide * 0.55, 0), 3.5 * big).fill(0xff8fa0);
            for (const side of [-1, 1]) {
                if (key === "mouse" || key === "gnawer") beasts.circle(...at(long * 0.55, side * wide * 0.75), 4.5 * big).fill(0xd9a0a0).stroke(edge);
                beasts.circle(...at(long + 2, side * wide * 0.3), 2.2 * big).fill(eye);
            }
            if (key === "gnawer") for (const side of [-1, 1]) beasts.poly([...at(long + 8, side * 6), ...at(long + 18, side * 3), ...at(long + 9, side * 1)]).fill(0xf6e7a8);
        }
    }

    // Stations show once explored; the arrow finds them before that.
    function drawLifts(robot, x, y) {
        for (const { node, index } of stations) node.visible = isKnown(index);
        const row = liftNear(robot.column, robot.row);
        pointer.visible = row !== null;
        if (row === null) return;
        const middle = (config.baseFirstColumn + config.baseLastColumn + 1) / 2 * size;
        const angle = Math.atan2((row + 0.5) * size - y, middle - x);
        const reach = size * 1.6 + Math.sin(time * 0.006) * 3;
        pointer.position.set(x + Math.cos(angle) * reach, y + Math.sin(angle) * reach);
        pointer.rotation = angle;
    }

    function drawVeil(ms) {
        hurtLeft = Math.max(0, hurtLeft - ms);
        heatLeft = Math.max(0, heatLeft - ms);
        const blow = hurtPeak * hurtLeft / hurtMs;
        const burn = Math.min(heatLeft / 150, 1) * (0.3 + 0.12 * Math.sin(time * 0.012));
        veil.alpha = Math.max(blow, burn);
        veil.visible = veil.alpha > 0;
    }

    // The camera position with the current shake, still inside what there is to see.
    function shaken(offset, most, way) {
        return Math.round(Math.min(Math.max(offset + way * shakeReach(), 0), most));
    }

    return {
        app,
        blackout: () => irisTime !== null,
        draw(robot, ms, hazards, critters) {
            time += ms;
            shakeLeft = Math.max(0, shakeLeft - ms);
            if (ms > 0) jitter = [Math.random() * 2 - 1, Math.random() * 2 - 1];   // still while paused

            trembling = hazards.trembling;
            falling.clear();
            for (const { index } of hazards.falling) falling.add(index);
            shaking.clear();
            for (const { index, left } of hazards.shaking) shaking.set(index, left);

            const at = position(robot);
            const x = (at.column + 0.5) * size;
            const y = (at.row + 0.5) * size;
            robotAt = { x, y };
            const cameraX = shaken(cameraOffset(x, config.viewWidth, worldWidth),
                worldWidth - config.viewWidth, jitter[0]);
            // Up and down that includes a row of sky above the map.
            const cameraY = shaken(cameraOffset(y + size, config.viewHeight, worldHeight + size),
                worldHeight + size - config.viewHeight, jitter[1]) - size;
            const cameraTop = Math.round(Math.min(cameraY, y - size));   // follows a high jump into the sky
            scene.position.set(-cameraX, config.hudHeight - cameraTop);

            const firstColumn = Math.floor(cameraX / size);
            const firstRow = Math.floor(cameraTop / size);
            // Each cell keeps its place in the map while in view, so that only those coming into view
            // are repainted as the camera travels.
            cells.forEach((cell, n) => {
                const right = wrap(n % columnsShown - firstColumn, columnsShown);
                const down = wrap(Math.floor(n / columnsShown) - firstRow, rowsShown);
                refreshCell(cell, firstColumn + right, firstRow + down);
            });

            drawPads();
            drawBeams(ms);
            drawThings(firstColumn, firstRow);
            drawRobot(robot, x, y, ms);
            drawReach(robot, x, y);
            drawLifts(robot, x, y);
            drawHazards(hazards, ms);
            animate(ms);
            drawShards(ms);
            trickle(hazards, ms);
            if (critters) drawCritters(critters);
            drawVeil(ms);
            drawIris(ms);
        },
        // Where the robot was last drawn, in the pixels of the view.
        robotOnScreen: () => ({ x: scene.position.x + robotAt.x, y: scene.position.y + robotAt.y }),
        // What has just happened: the events listed in robot.js, and hazards.js's
        // { type: "exploded", index, cells, cause }. Those with nothing to show are ignored.
        notify(event) {
            if (event.type === "hit" || event.type === "broke") burst(event);
            else if (event.type === "washed") drift(event);
            else if (event.type === "found") {
                const { x, y } = cellCentre(event.index);
                for (let i = 0; i < 14; i++) chip(x, y, i % 2 ? 0xffd25a : 0xffffff, 0.16, 3 + Math.random() * 4);
            }
            else if (event.type === "spent") {
                irisTime = 0;
                irisTool = event.tool;
            }
            else if (event.type === "dug" && isKnown(event.index)) puff(event.index, 4, 7);
            else if (event.type === "rumble" && isKnown(event.index)) shake(7, 450);
            else if (event.type === "bumped") {
                shake(9, 320);
                puff(event.index, 12, 12);
            }
            else if (event.type === "laser") {
                shots.push({ from: { x: event.x * size, y: event.y * size }, to: cellCentre(event.index), age: 0 });
                shake(3);
            }
            else if (event.type === "teleport") {
                for (const index of [event.from, event.index]) puff(index, 10, 12);
            }
            else if (event.type === "exploded") blast(event);
            else if (event.type === "steam" && isKnown(event.index)) puff(event.index, 16, 16);
            else if (event.type === "slam" && isKnown(event.index)) {
                const { x, y } = cellCentre(event.index);
                const close = robotAt && Math.max(Math.abs(x - robotAt.x), Math.abs(y - robotAt.y)) <= config.tremor.near * size;
                if (close) shake(Math.min(4 + event.size + event.dropped, 14), 300);
                dust({ index: event.index, cells: event.size });
            }
            else if (event.type === "hurt") wound(event);
            else if (event.type === "blocked") sparks(event);
            else if (event.type === "landed" && event.cells >= 2) dust(event);
            else if (event.type === "rescued") settle(event.wrecked);
        }
    };
}
