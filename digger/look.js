// How the robot looks: it grows with what has been fitted to it, and wears what it has earned.
// Drawn in a 48 by 48 box centred on the robot, facing right. No PixiJS here: the draw functions are
// handed a PIXI.Graphics.

// A new coat of paint every few upgrades: assets/robot-body-{n}.svg from the second on.
export const RANKS = [
    { from: 0, name: "Rustbucket" },
    { from: 3, name: "Prospector" },
    { from: 7, name: "Miner" },
    { from: 12, name: "Foreman" },
    { from: 19, name: "Deep Delver" },
    { from: 28, name: "Legend" }
];

export const drillTints = [0xffffff, 0xffd6a0, 0xe8a35c, 0x9fd4ff, 0xc9adff, 0x86f6ff];

const marks = [5, 15, 30, 45];   // people met for the next hat, curios found for the next flag
const step = count => marks.filter(mark => count >= mark).length;

export function rankOf(robot) {
    const fitted = Object.values(robot.upgrades).reduce((sum, level) => sum + level, 0);
    return RANKS.filter(rank => fitted >= rank.from).length - 1;
}

export function lookOf(robot) {
    const { motors, drill, cargo, hull, shocks, jump, claws, jetpack, lamp, shield } = robot.upgrades;
    return {
        rank: rankOf(robot),
        drill,
        wheels: motors >= 3 ? 2 : motors >= 1 ? 1 : 0,
        pack: cargo,
        plates: hull,
        springs: shocks,
        pistons: jump,
        claws,
        jets: jetpack,
        lamp,
        shield,
        hat: step(robot.met.length),
        flag: step(robot.found.length)
    };
}

const outline = 0x222222;
const steel = 0x9aa3ad;
const darkSteel = 0x596069;
const gold = 0xffc933;

const edge = width => ({ width, color: outline });

// Everything that goes behind the body.
export function drawBehind(pen, look) {
    if (look.shield) {
        pen.circle(0, 0, 22).stroke({ width: 1.5 + look.shield * 1.5, color: 0xff7a30, alpha: 0.55 });
    }
    // Jet tanks, outermost.
    for (let n = 0; n < look.jets; n++) {
        const x = -27 - n * 5;
        pen.roundRect(x, -10, 6, 20, 3).fill(steel).stroke(edge(1.2));
        pen.rect(x + 1, 10, 4, 3).fill(darkSteel);
        pen.rect(x + 1, -6, 4, 3).fill(0x4fd1ff);
    }
    // A pack that swells with the cargo upgrades.
    if (look.pack) {
        const width = 5 + look.pack;
        const height = 12 + look.pack * 3;
        const x = -16 - width + 2;
        pen.roundRect(x, -height / 2 - 2, width, height, 3).fill(0x8b6a3a).stroke(edge(1.5));
        pen.rect(x, -3, width, 3).fill(0x5d4626);
        if (look.pack >= 4) pen.circle(x + width / 2, -height / 2 - 4, 4).fill(0xb08a50).stroke(edge(1.2));
    }
    // Claws poke out on both sides.
    if (look.claws) {
        const reach = 2 + look.claws;
        for (const side of [-1, 1]) {
            for (const y of [-9, 7]) {
                pen.poly([side * 16, y - 3, side * (17 + reach), y, side * 16, y + 3]).fill(0xffa53a).stroke(edge(1));
            }
        }
    }
}

// Under the body: what it rolls on, and what it springs on.
export function drawUnder(pen, look) {
    for (const x of [-12, 12]) {
        if (!look.springs) continue;
        pen.moveTo(x - 3, 11);
        for (let n = 0; n < 3; n++) pen.lineTo(x + 3, 12.5 + n * 3).lineTo(x - 3, 14 + n * 3);
        pen.stroke({ width: 1 + look.springs * 0.3, color: steel });
    }
    if (look.pistons) {
        for (const x of [-19, 15]) pen.roundRect(x, 10, 4, 10 + look.pistons, 2).fill(look.pistons > 1 ? gold : steel).stroke(edge(1));
    }
    if (look.wheels === 0) {
        pen.roundRect(-16, 15, 32, 9, 4.5).fill(outline);
        for (const x of [-10, 0, 10]) pen.circle(x, 19.5, 3).fill(0x8b8e98);
        return;
    }
    // Tracks.
    const big = look.wheels > 1;
    const half = big ? 21 : 19;
    pen.roundRect(-half, 14, half * 2, 10, 5).fill(0x34373d).stroke(edge(1.5));
    for (let x = -half + 4; x < half - 2; x += 5) pen.rect(x, 22.5, 2.5, 2).fill(0x6c7078);
    for (const x of [-half + 6, -4.5, 4.5, half - 6]) pen.circle(x, 19, big ? 3.6 : 3).fill(big ? 0xff8c2e : 0x8b8e98);
}

// Everything on top of the body.
export function drawFront(pen, look) {
    if (look.plates >= 1) pen.roundRect(16, 2, 5, 12, 2).fill(steel).stroke(edge(1.2));
    if (look.plates >= 2) {
        for (const x of [-14, 14]) for (const y of [-14, 12]) pen.circle(x, y, 1.8).fill(0xe8edf2).stroke(edge(0.8));
    }
    if (look.plates >= 3) pen.roundRect(-18, 9, 36, 6, 2).fill(darkSteel).stroke(edge(1.2));
    if (look.plates >= 4) pen.poly([-14, -17, 14, -17, 17, -12, -17, -12]).fill(steel).stroke(edge(1.2));
    if (look.plates >= 5) pen.roundRect(-19, -19, 38, 36, 9).stroke({ width: 2, color: gold });

    // The headlamp grows, then throws a beam.
    if (look.lamp >= 2) pen.poly([15, -13, 36, -22, 36, -3]).fill({ color: 0xfff2a8, alpha: 0.22 });
    if (look.lamp >= 1) pen.circle(14, -13, 7 + look.lamp).fill({ color: 0xfff2a8, alpha: 0.3 });
    pen.circle(14, -13, 2.5 + look.lamp * 1.2).fill(look.lamp ? 0xfff6c0 : 0xcfd4d9).stroke(edge(1));

    if (look.flag) {
        const color = [0xffffff, 0x2ecc71, 0x3a8dff, gold][look.flag - 1];
        pen.moveTo(-13, -17).lineTo(-13, -33).stroke({ width: 1.5, color: darkSteel });
        pen.poly([-13, -33, -3, -30, -13, -27]).fill(color).stroke(edge(0.8));
    }
    drawHat(pen, look.hat);
}

function drawHat(pen, hat) {
    if (hat === 1) {   // flat cap
        pen.roundRect(-9, -24, 18, 7, 3.5).fill(0x7a6a55).stroke(edge(1.2));
        pen.roundRect(3, -19.5, 11, 3, 1.5).fill(0x5f5242).stroke(edge(1));
    } else if (hat === 2) {   // hard hat
        pen.moveTo(-10, -18).arc(0, -18, 10, Math.PI, 0).closePath().fill(0xffd21f).stroke(edge(1.2));
        pen.roundRect(-13, -19, 26, 3, 1.5).fill(0xffd21f).stroke(edge(1));
        pen.rect(-1.5, -28, 3, 9).fill(0xe0b000);
    } else if (hat === 3) {   // top hat
        pen.rect(-7, -32, 14, 14).fill(0x1c1c22).stroke(edge(1.2));
        pen.rect(-7, -23, 14, 3).fill(0xb3263a);
        pen.roundRect(-12, -19, 24, 3, 1.5).fill(0x1c1c22).stroke(edge(1));
    } else if (hat === 4) {   // crown
        pen.poly([-10, -17, -10, -29, -5, -23, 0, -31, 5, -23, 10, -29, 10, -17]).fill(gold).stroke(edge(1.3));
        for (const x of [-5, 0, 5]) pen.circle(x, -20, 1.5).fill(0xff3b4e);
    }
}
