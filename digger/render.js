// PixiJS comes from the page as the global PIXI. Nothing here touches it until createRenderer runs.
import { config } from "./config.js";
import { EMPTY, FLOOR, ROCK, SAND, WATER, cellIndex, damage, isInside } from "./world.js";
import { isRevealed, isVisible } from "./fog.js";
import { position, touches } from "./robot.js";

const towards = { right: [1, 0], down: [0, 1], left: [-1, 0], up: [0, -1] };
const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // top, right, bottom, left: a quarter turn apart

const crackAt = [0.4, 0.75];   // damage at which the second and third crack stages show
const dimAlpha = 0.55;         // darkness over revealed cells that are out of sight,
const dimTint = 0x737373;      // and the same as a tint
const frontWaterAlpha = 0.35;  // second coat of water, drawn over the robot
const skyRows = 8;             // above the map, more than the highest jump
const shakeMs = 140;           // after a drill hit
const blastMs = 320;           // the flash of an explosion
const hurtMs = 400;            // the red flash after a blow
const heatMs = 400;            // how long one burn keeps the gentle pulse going

// Left (or top) edge of the view in world pixels: centred on the focus, kept inside the map.
export function cameraOffset(focus, viewSize, worldSize) {
    return Math.min(Math.max(focus - viewSize / 2, 0), worldSize - viewSize);
}

// Which of the three drawings a rock cell uses: scattered, but the same on every visit.
function variant(column, row) {
    let hash = Math.imul(column, 0x27d4eb2d) ^ Math.imul(row + 1, 0x165667b1);
    hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
    return ((hash ^ (hash >>> 13)) >>> 0) % 3;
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
    const variants = name => Promise.all([1, 2, 3].map(n => loadDrawing(`${name}-${n}`)));
    const [rocks, gems, cracks, body, drill, base, sand, water, charge] = await Promise.all([
        Promise.all(config.rocks.map(rock => variants(`rock-${rock.key}`))),
        Promise.all(config.gems.map(gem => loadDrawing(`gem-${gem.key}`))),
        variants("crack"),
        loadDrawing("robot-body"),
        loadDrawing("robot-drill"),
        loadDrawing("base", baseWidth),
        loadDrawing("sand"),
        loadDrawing("water"),
        loadDrawing("charge")
    ]);
    return { rocks, gems, cracks, body, drill, base, sand, water, charge };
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
        antialias: true
    });
    const art = await loadArt();
    const standIns = config.rocks.map(rock => standIn(rock.key, rock.color));
    const chargeArt = art.charge ?? standIn("charge");
    const dot = dotTexture();
    parent.appendChild(app.canvas);

    // Back to front: the cells, the base, the robot, falling rubble, charges, the water over all
    // of those, then lights and flying bits.
    const scene = new PIXI.Container();
    const ground = new PIXI.Container();
    const base = new PIXI.Sprite();
    const robotNode = new PIXI.Container();
    const rubble = spritePool(sprite => sprite.anchor.set(0.5));
    const charges = spritePool(sprite => sprite.anchor.set(0.5));
    const wading = new PIXI.Container();
    const lights = spritePool(sprite => {
        sprite.anchor.set(0.5);
        sprite.blendMode = "add";
    });
    const effects = new PIXI.Container();
    const sky = new PIXI.Sprite();
    paint(sky, null, config.colors.sky, worldWidth, skyRows * size);
    sky.position.set(0, -skyRows * size);
    scene.addChild(sky, ground, base, robotNode, rubble.layer, charges.layer, wading, lights.layer, effects);
    app.stage.addChild(scene);   // the top bar, added later, covers what scrolls up behind it

    // Over the view when the robot is hurt.
    const veil = new PIXI.Sprite();
    paint(veil, veilTexture(), 0xffffff, config.viewWidth, config.viewHeight);
    veil.position.set(0, config.hudHeight);
    veil.visible = false;
    app.stage.addChild(veil);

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

    // Wheels under the body, so that it stands on the floor of its cell.
    const wheels = new PIXI.Graphics()
        .roundRect(-16, 15, 32, 9, 4.5)
        .fill(config.colors.outline)
        .circle(-10, 19.5, 3)
        .circle(0, 19.5, 3)
        .circle(10, 19.5, 3)
        .fill(0x8b8e98);
    wheels.scale.set(size / 48);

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
    robotNode.addChild(wheels, body, drill, ...grips);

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
        const shade = new PIXI.Sprite();
        paint(shade, null, 0x000000, size);
        const gem = new PIXI.Sprite();
        gem.anchor.set(0.5);
        gem.position.set(size / 2, size / 2);
        root.addChild(block, ...shadows, fluid, crack, shade, gem);   // the gem stays bright in the dark
        ground.addChild(root);
        const water = new PIXI.Sprite();
        wading.addChild(water);
        cells.push({ root, block, shadows, fluid, crack, shade, gem, water });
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
        return art.rocks[rock - 1][variant(column, rock === ROCK.rubble ? 0 : row)] ?? standIns[rock - 1];
    }

    const columnOf = index => index % world.columns;
    const rowOf = index => Math.floor(index / world.columns);
    const isKnown = index => isRevealed(world, columnOf(index), rowOf(index));

    const falling = new Set();   // cells whose rock is on its way down
    const shaking = new Map();   // cells whose rock is about to be: index to ms left

    // Whether the player can see that there is rock here.
    function showsRock(column, row) {
        if (!isInside(world, column, row) || !isRevealed(world, column, row)) return false;
        const index = cellIndex(world, column, row);
        return world.rock[index] !== EMPTY && !falling.has(index);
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
        cell.water.visible = flow === WATER;
        if (!inside) return;

        let x = column * size;
        let y = row * size;
        const wait = known ? shaking.get(index) : undefined;
        if (wait !== undefined) {   // it rattles harder and harder before it goes
            const reach = 1.5 + 2 * (1 - Math.min(wait / config.rubble.shakeMs, 1));
            x += Math.sin(time * 0.09 + index) * reach;
            y += Math.sin(time * 0.13 + index) * reach / 2;
        }
        cell.root.position.set(x, y);

        if (!known) paint(cell.block, null, config.colors.fog, size);
        else if (rock === FLOOR) paint(cell.block, null, config.colors.floor, size);
        else if (rock !== EMPTY) {
            paint(cell.block, rockArt(rock, column, row), config.rocks[rock - 1].color, size);
        } else paint(cell.block, null, row === 0 ? config.colors.sky : config.colors.tunnel, size);

        const hollow = known && rock === EMPTY && row > 0 && flow !== SAND;
        cell.shadows.forEach((shadow, n) => {
            shadow.visible = hollow && showsRock(column + sides[n][0], row + sides[n][1]);
        });

        cell.fluid.visible = flow > 0;
        cell.fluid.alpha = flow === WATER && !art.water ? 0.7 : 1;
        if (flow === SAND) paint(cell.fluid, art.sand, config.colors.sand, size);
        if (flow === WATER) {
            paint(cell.fluid, art.water, config.colors.water, size);
            paint(cell.water, art.water, config.colors.water, size);
            cell.water.position.set(column * size, row * size);
            cell.water.alpha = seen ? frontWaterAlpha : frontWaterAlpha / 2;
        }

        const wear = rock === EMPTY ? 0 : damage(world, index);
        const cracks = art.cracks[crackAt.filter(threshold => wear >= threshold).length];
        cell.crack.visible = wear > 0 && cracks !== null;
        if (cell.crack.visible) paint(cell.crack, cracks, 0xffffff, size);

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
        for (let i = 0; i < (event.blast ? 5 : broke ? 14 : 4); i++) {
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

    function drift(event) {
        const { x, y } = cellCentre(event.index);
        const sprite = fling(x, y, {
            vx: Math.random() < 0.5 ? -0.03 : 0.03,
            vy: -0.05,
            gravity: 0,
            spin: 0.002,
            life: 1000
        });
        paintGem(sprite, event.gem, size * 0.6);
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

    // What hazards.js has going on, and the flashes of what has gone off.
    function drawHazards(hazards, ms) {
        for (const { index, elapsed } of hazards.falling) {
            const rock = world.rock[index];
            // Shown too while it drops into view from the dark.
            if (rock === EMPTY || !isKnown(index) && !isKnown(index + world.columns)) continue;
            const column = columnOf(index);
            const row = rowOf(index);
            const x = (column + 0.5) * size;
            const y = (row + 0.5 + Math.min(elapsed / config.rubble.fallMs, 1)) * size;
            const block = rubble.take();
            paint(block, rockArt(rock, column, row), config.rocks[rock - 1].color, size);
            block.rotation = 0;
            block.position.set(x, y);
            if (!isVisible(world, column, row)) block.tint = dimTint;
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

    function drawRobot(robot, x, y) {
        robotNode.position.set(x, y);
        // Facing up or down, it stays turned the way it last walked.
        if (robot.facing === "left") mirrored = true;
        else if (robot.facing === "right") mirrored = false;
        body.scale.x = mirrored ? -bodyScale : bodyScale;

        const [dx, dy] = towards[robot.facing];
        const reach = drillRest + (robot.dig && !robot.dig.blocked ? Math.sin(time * 0.1) * 2 : 0);
        drill.position.set(dx * reach, dy * reach);
        drill.rotation = dy * Math.PI / 2;
        drill.scale.x = dx < 0 ? -drillScale : drillScale;   // mirrored, so that it stays lit from above

        // Clamps show on each side that has a wall to hold.
        grips.forEach((grip, n) => {
            grip.visible = robot.clinging && touches(robot, world, n ? 1 : -1);
        });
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
        draw(robot, ms, hazards) {
            time += ms;
            shakeLeft = Math.max(0, shakeLeft - ms);
            if (ms > 0) jitter = [Math.random() * 2 - 1, Math.random() * 2 - 1];   // still while paused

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
            cells.forEach((cell, n) => {
                drawCell(cell, firstColumn + n % columnsShown, firstRow + Math.floor(n / columnsShown));
            });

            drawRobot(robot, x, y);
            drawHazards(hazards, ms);
            animate(ms);
            drawVeil(ms);
        },
        // What has just happened: the events listed in robot.js, and hazards.js's
        // { type: "exploded", index, cells, cause }. Those with nothing to show are ignored.
        notify(event) {
            if (event.type === "hit" || event.type === "broke") burst(event);
            else if (event.type === "washed") drift(event);
            else if (event.type === "exploded") blast(event);
            else if (event.type === "hurt") wound(event);
            else if (event.type === "blocked") sparks(event);
            else if (event.type === "landed" && event.cells >= 2) dust(event);
            else if (event.type === "rescued") settle(event.wrecked);
        }
    };
}
