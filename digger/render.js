// PixiJS comes from the page as the global PIXI. Nothing here touches it until createRenderer runs.
import { config } from "./config.js";
import { EMPTY, FLOOR, SAND, WATER, cellIndex, damage, isInside } from "./world.js";
import { inSight, isRevealed } from "./fog.js";
import { position } from "./robot.js";

const angles = { right: 0, down: Math.PI / 2, left: Math.PI, up: -Math.PI / 2 };
const sides = [[0, -1], [1, 0], [0, 1], [-1, 0]];   // top, right, bottom, left: a quarter turn apart

const crackAt = [0.4, 0.75];   // damage at which the second and third crack stages show
const dimAlpha = 0.55;         // darkness over revealed cells that are out of sight
const frontWaterAlpha = 0.35;  // second coat of water, drawn over the robot
const shakeMs = 140;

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
    const [rocks, gems, cracks, body, drill, base, sand, water] = await Promise.all([
        Promise.all(config.rocks.map(rock => variants(`rock-${rock.key}`))),
        Promise.all(config.gems.map(gem => loadDrawing(`gem-${gem.key}`))),
        variants("crack"),
        loadDrawing("robot-body"),
        loadDrawing("robot-drill"),
        loadDrawing("base", baseWidth),
        loadDrawing("sand"),
        loadDrawing("water")
    ]);
    return { rocks, gems, cracks, body, drill, base, sand, water };
}

// Shows a drawing at the given size, or a flat colour where there is none.
function paint(sprite, texture, color, width, height = width) {
    sprite.texture = texture ?? PIXI.Texture.WHITE;
    sprite.tint = texture ? 0xffffff : color;
    sprite.setSize(width, height);
}

// A strip fading from dark to clear: the shadow that rock casts into a tunnel.
function shadowTexture() {
    const canvas = document.createElement("canvas");
    canvas.width = 4;
    canvas.height = 16;
    const context = canvas.getContext("2d");
    const gradient = context.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, "rgba(0, 0, 0, 0.6)");
    gradient.addColorStop(1, "rgba(0, 0, 0, 0)");
    context.fillStyle = gradient;
    context.fillRect(0, 0, canvas.width, canvas.height);
    return PIXI.Texture.from(canvas);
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
    parent.appendChild(app.canvas);

    // Back to front: the cells, the base, the robot, the water it wades in, flying bits.
    const scene = new PIXI.Container();
    const ground = new PIXI.Container();
    const base = new PIXI.Sprite();
    const robotNode = new PIXI.Container();
    const wading = new PIXI.Container();
    const effects = new PIXI.Container();
    scene.addChild(ground, base, robotNode, wading, effects);
    app.stage.addChild(scene);   // the top bar, added later, covers what scrolls up behind it

    paint(base, art.base, config.colors.base,
        (config.baseLastColumn - config.baseFirstColumn + 1) * size, size);
    base.position.set(config.baseFirstColumn * size, 0);

    // Drawn facing right, then rotated around the centre.
    const body = new PIXI.Sprite();
    const drill = new PIXI.Sprite();
    body.anchor.set(0.5);
    drill.anchor.set(0.5);
    paint(body, art.body, config.colors.robot, art.body ? size : size * 0.72);
    paint(drill, art.drill, config.colors.drill, art.drill ? size : size * 0.25);
    const drillRest = art.drill ? 0 : size * 0.375;
    robotNode.addChild(body, drill);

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

    // Whether the player can see that there is rock here.
    function showsRock(column, row) {
        return isInside(world, column, row) && isRevealed(world, column, row)
            && world.rock[cellIndex(world, column, row)] !== EMPTY;
    }

    function drawCell(cell, column, row, robot) {
        const inside = isInside(world, column, row);
        const index = cellIndex(world, column, row);
        const known = inside && isRevealed(world, column, row);
        const rock = known ? world.rock[index] : EMPTY;
        const flow = known ? world.fluid[index] : 0;
        const seen = row === 0 || inSight(column, row, robot.column, robot.row);

        cell.root.visible = inside;
        cell.water.visible = flow === WATER;
        if (!inside) return;
        cell.root.position.set(column * size, row * size);

        if (!known) paint(cell.block, null, config.colors.fog, size);
        else if (rock === FLOOR) paint(cell.block, null, config.colors.floor, size);
        else if (rock !== EMPTY) {
            paint(cell.block, art.rocks[rock - 1][variant(column, row)], config.rocks[rock - 1].color, size);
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

        const wear = known ? damage(world, index) : 0;
        const cracks = art.cracks[crackAt.filter(threshold => wear >= threshold).length];
        cell.crack.visible = wear > 0 && cracks !== null;
        if (cell.crack.visible) paint(cell.crack, cracks, 0xffffff, size);

        // One black sheet does both: a slight darkening of worn rock (more if there are no cracks
        // to show it) and the dimming of what is out of sight.
        const worn = wear * (cracks ? 0.25 : 0.7);
        const dim = known && !seen ? dimAlpha : 0;
        cell.shade.alpha = 1 - (1 - worn) * (1 - dim);
        cell.shade.visible = cell.shade.alpha > 0;

        const gem = known ? world.gem[index] : 0;
        cell.gem.visible = gem > 0;
        if (gem) {
            paintGem(cell.gem, gem, size);
            cell.gem.alpha = seen ? 1 : 0.8;
        }
    }

    // Chips and washed gems, in world pixels. Their sprites are reused.
    const particles = [];
    const spare = [];
    let robotAt = null;   // where the robot was last drawn
    let shakeLeft = 0;
    let shakeSize = 0;    // pixels
    let time = 0;

    // Adds a sprite that flies off and fades; the caller paints it.
    function fling(x, y, motion) {
        const sprite = spare.pop() ?? effects.addChild(new PIXI.Sprite());
        sprite.anchor.set(0.5);
        sprite.position.set(x, y);
        sprite.rotation = 0;
        sprite.alpha = 1;
        sprite.visible = true;
        particles.push({ sprite, age: 0, ...motion });
        return sprite;
    }

    function animate(ms) {
        for (let i = particles.length - 1; i >= 0; i--) {
            const particle = particles[i];
            const { sprite } = particle;
            particle.age += ms;
            if (particle.age >= particle.life) {
                sprite.visible = false;
                spare.push(sprite);
                particles.splice(i, 1);
                continue;
            }
            particle.vy += particle.gravity * ms;
            sprite.x += particle.vx * ms;
            sprite.y += particle.vy * ms;
            sprite.rotation += particle.spin * ms;
            sprite.alpha = 1 - (particle.age / particle.life) ** 2;
        }
    }

    function cellCentre(index) {
        return {
            x: (index % world.columns + 0.5) * size,
            y: (Math.floor(index / world.columns) + 0.5) * size
        };
    }

    function burst(event) {
        const broke = event.type === "broke";
        const color = config.rocks.find(rock => rock.key === event.material)?.color ?? config.colors.sand;
        let { x, y } = cellCentre(event.index);
        // A hit throws chips off the face being drilled, a break from the whole cell.
        if (!broke && robotAt) {
            x += (robotAt.x - x) * 0.4;
            y += (robotAt.y - y) * 0.4;
        }
        for (let i = 0; i < (broke ? 14 : 4); i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = (broke ? 0.16 : 0.1) * (0.4 + Math.random() * 0.6);
            const chip = fling(x + Math.cos(angle) * 6, y + Math.sin(angle) * 6, {
                vx: Math.cos(angle) * speed,   // pixels per ms
                vy: Math.sin(angle) * speed - 0.08,
                gravity: 0.0007,
                spin: (Math.random() - 0.5) * 0.03,
                life: 250 + Math.random() * 250
            });
            paint(chip, null, color, 3 + Math.random() * (broke ? 6 : 3));
        }
        // A weaker knock doesn't cut short a stronger shake still going on.
        shakeSize = Math.max(broke ? 5 : 2, shakeSize * shakeLeft / shakeMs);
        shakeLeft = shakeMs;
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

    // The camera position with the current shake, still inside the map.
    function shaken(offset, most) {
        const reach = shakeSize * shakeLeft / shakeMs;
        return Math.round(Math.min(Math.max(offset + (Math.random() * 2 - 1) * reach, 0), most));
    }

    return {
        app,
        draw(robot, ms) {
            time += ms;
            shakeLeft = Math.max(0, shakeLeft - ms);

            const at = position(robot);
            const x = (at.column + 0.5) * size;
            const y = (at.row + 0.5) * size;
            robotAt = { x, y };
            const cameraX = shaken(cameraOffset(x, config.viewWidth, worldWidth), worldWidth - config.viewWidth);
            const cameraY = shaken(cameraOffset(y, config.viewHeight, worldHeight), worldHeight - config.viewHeight);
            scene.position.set(-cameraX, config.hudHeight - cameraY);

            const firstColumn = Math.floor(cameraX / size);
            const firstRow = Math.floor(cameraY / size);
            cells.forEach((cell, n) => {
                drawCell(cell, firstColumn + n % columnsShown, firstRow + Math.floor(n / columnsShown), robot);
            });

            robotNode.position.set(x, y);
            robotNode.rotation = angles[robot.facing];
            drill.x = drillRest + (robot.dig ? Math.sin(time * 0.1) * 2 : 0);

            animate(ms);
        },
        // What the robot just did: { type: "hit" | "broke", index, material } or
        // { type: "washed", index, gem }.
        notify(event) {
            if (event.type === "washed") drift(event);
            else if (event.type === "hit" || event.type === "broke") burst(event);
        }
    };
}
