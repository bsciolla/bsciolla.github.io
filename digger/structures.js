// What somebody built, long ago: streets, vaults, works. Drawn afresh each time in the marks of
// layouts.js, like formations.js.
import { canvas, lines, oneOf, roll, walled } from "./formations.js";

// Towers along a street in a great cavern: floors, doors, ladders to the roofs, and flooded cellars.
// Roofs are close enough to jump between, and high enough to hurt.
function city(random) {
    const width = roll(random, 30, 38), height = 17;
    const grid = walled(width, height);
    const street = height - 3;
    grid[street].fill("#");
    grid[height - 2].fill("#");
    const rooms = [];   // [left, right, row of the floor]
    let wide = roll(random, 5, 7);
    for (let left = 2; left + wide < width - 1;) {
        const right = left + wide - 1;
        const floors = roll(random, 2, 4);
        const ladder = random() < 0.5 ? left + 1 : right - 1;
        for (let floor = 0; floor < floors; floor++) {
            const ground = street - floor * 3;
            for (let x = left; x <= right; x++) grid[ground - 3][x] = "Y";   // the floor above, or the roof
            for (const x of [left, right]) {
                grid[ground - 1][x] = grid[ground - 2][x] = "J";
                // Doors at street level, and a window here and there higher up.
                if (floor === 0) grid[ground - 1][x] = grid[ground - 2][x] = ".";
                else if (random() < 0.4) grid[ground - 1][x] = ".";
            }
            rooms.push([left, right, ground]);
            if (floor > 0 && random() < 0.3) grid[ground][left + 2] = "F";
        }
        for (let y = street - 1; y >= street - floors * 3; y--) grid[y][ladder] = "|";
        if (random() < 0.4) {   // a cellar full of water under the street
            for (let x = left + 1; x < right; x++) grid[height - 2][x] = "W";
        }
        left = right + 1 + roll(random, 2, 3);
        wide = roll(random, 5, 7);
    }
    // What was left behind. Away from the ladder and the walls.
    const spot = ([left, right, ground]) => [left + 2 + Math.floor(random() * (right - left - 3)), ground];
    for (const room of rooms) {
        const [x, ground] = spot(room);
        if (random() < 0.45 && grid[ground][x] !== "F") grid[ground][x] = "$";
        else if (random() < 0.2) grid[ground - 2][x] = "R";
    }
    for (const mark of ["@", "*"]) {
        const [x, ground] = spot(oneOf(random, rooms));
        grid[ground][x] = "$";
        grid[ground - 1][x] = mark;
    }
    return lines(grid);
}

// Row upon row of niches: some stuffed with sand, some hung with loose stone, some connected.
function catacombs(random) {
    const across = roll(random, 5, 6), down = roll(random, 3, 4);
    const grid = walled(across * 4 + 1, down * 3 + 1, "J");
    const niches = canvas(across, down, "");
    for (let j = 0; j < down; j++) {
        for (let i = 0; i < across; i++) {
            const kind = niches[j][i] = oneOf(random, [".", ".", ".", "S", "R", "$"]);
            for (let y = 1; y <= 2; y++) {
                for (let x = 1; x <= 3; x++) grid[j * 3 + y][i * 4 + x] = kind === "S" ? "S" : ".";
            }
            if (kind === "R") grid[j * 3 + 1][i * 4 + 2] = "R";
            if (kind === "$") grid[j * 3 + 2][i * 4 + 1] = grid[j * 3 + 2][i * 4 + 3] = "$";
        }
    }
    // Ways through, never into sand: it would pour out.
    const dry = (j, i) => niches[j][i] !== "S";
    for (let j = 0; j < down; j++) {
        for (let i = 0; i < across; i++) {
            if (!dry(j, i)) continue;
            if (i + 1 < across && dry(j, i + 1) && random() < 0.45) grid[j * 3 + 2][i * 4 + 4] = ".";
            if (j + 1 < down && dry(j + 1, i) && random() < 0.3) grid[j * 3 + 3][i * 4 + 2] = ".";
        }
    }
    for (const mark of ["@", "*"]) {
        const i = roll(random, 0, across - 1), j = roll(random, 0, down - 1);
        if (!dry(j, i)) continue;
        grid[j * 3 + 2][i * 4 + 2] = mark;
        grid[j * 3 + 3][i * 4 + 2] = "J";
    }
    return lines(grid);
}

// A long straight tunnel: platforms, pillars, a flooded stretch and a roof that is not what it was.
function metro(random) {
    const width = roll(random, 34, 44);
    const grid = walled(width, 8);
    grid[4].fill("#");
    grid[5].fill("#");
    grid[6].fill("#");
    const flood = roll(random, 10, width - 20), wet = roll(random, 6, 9);
    for (let x = flood; x < flood + wet; x++) grid[4][x] = grid[5][x] = "W";
    for (let x = 6; x < width - 4; x += 7) grid[1][x] = grid[2][x] = "N";
    for (const left of [2, width - 8]) {
        for (let x = left; x < left + 6; x++) if (grid[2][x] === ".") grid[2][x] = "=";
    }
    const rotten = roll(random, 8, width - 14);
    for (let x = rotten; x < rotten + 5; x++) if (grid[1][x] === ".") grid[1][x] = "C";
    for (let x = 3; x < width - 3; x += 4) if (grid[4][x] === "#" && random() < 0.4) grid[4][x] = "$";
    grid[3][2] = "@";
    grid[3][width - 3] = "*";
    grid[4][2] = grid[4][width - 3] = "#";
    return lines(grid);
}

// A stepped temple standing in the dark: a low way in, a strongroom, and a load of sand over it.
function ziggurat(random) {
    const width = 2 * roll(random, 12, 14) + 1, height = 14;
    const grid = walled(width, height);
    const middle = Math.floor(width / 2), ground = height - 1;
    for (let y = 3; y < ground; y++) {
        const inset = 2 + Math.floor((ground - 1 - y) / 2) * 2;
        for (let x = inset; x < width - inset; x++) grid[y][x] = "J";
    }
    // The way in, from either side, and the strongroom it leads to.
    for (let x = 2; x < width - 2; x++) grid[ground - 2][x] = ".";
    for (let x = middle - 3; x <= middle + 3; x++) grid[ground - 3][x] = grid[ground - 2][x] = ".";
    for (let x = middle - 3; x <= middle + 3; x++) grid[ground - 1][x] = "$";
    grid[ground - 2][middle + roll(random, -2, 2)] = "*";
    // Sand, held up by two cracked stones.
    for (let y = ground - 7; y <= ground - 5; y++) {
        for (let x = middle - 2; x <= middle + 2; x++) grid[y][x] = "S";
    }
    grid[ground - 4][middle - 1] = grid[ground - 4][middle + 1] = "C";
    return lines(grid);
}

// Houses cut into both walls of a chasm, a few planks across, and water a long way down.
function cliffHomes(random) {
    const width = 28, height = 19;
    const grid = walled(width, height, "#");
    const gorge = [10, 17];
    for (let y = 1; y < height - 2; y++) {
        for (let x = gorge[0]; x <= gorge[1]; x++) grid[y][x] = ".";
    }
    for (let x = gorge[0]; x <= gorge[1]; x++) grid[height - 2][x] = "W";
    for (const [left, right, inner] of [[3, 9, 4], [18, 24, 23]]) {
        const homes = [1, 5, 9, 13].map(y => y + roll(random, 0, 1));
        homes.forEach((y, n) => {
            for (let x = left; x <= right; x++) grid[y][x] = grid[y + 1][x] = ".";
            if (random() < 0.5) grid[y + 2][roll(random, left + 1, right - 1)] = "$";
            if (random() < 0.3) grid[y][inner] = "R";
            // A ladder down to the home below.
            if (n < homes.length - 1 && random() < 0.6) {
                for (let to = y + 1; to <= homes[n + 1] + 1; to++) grid[to][inner] = "|";
            }
        });
    }
    for (const y of [4, 8, 12]) {
        if (random() < 0.55) {
            for (let x = gorge[0]; x <= gorge[1]; x++) grid[y][x] = "=";
        }
    }
    // Someone still lives in one of the lowest homes.
    const x = random() < 0.5 ? 6 : 21;
    const floor = grid.findLastIndex((line, y) => y < height - 2 && line[x] === ".") + 1;
    grid[floor - 1][x] = "@";
    grid[floor][x] = "#";
    return lines(grid);
}

// Tanks on stilts over a works floor: water over the fire grate, petroleum well away from it.
function foundry(random) {
    const width = roll(random, 28, 32), height = 14;
    const grid = walled(width, height);
    const tank = (left, wide, liquid) => {
        for (let y = 3; y <= 7; y++) {
            for (let x = left; x < left + wide; x++) {
                grid[y][x] = y === 7 || x === left || x === left + wide - 1 ? "Y" : y > 3 ? liquid : ".";
            }
        }
        for (let y = 8; y < height - 1; y++) grid[y][left] = grid[y][left + wide - 1] = "N";
    };
    const wide = roll(random, 8, 10);
    const [near, far] = random() < 0.5 ? [2, width - 2 - wide] : [width - 2 - wide, 2];
    tank(near, wide, "W");
    tank(far, wide, "P");
    for (let x = near + 2; x < near + wide - 2; x++) grid[height - 2][x] = "H";
    // Catwalks between the tanks, and what fell off them.
    const [from, to] = [Math.min(near, far) + wide, Math.max(near, far)];
    for (let x = from; x < to; x++) grid[4][x] = "=";
    for (let x = from + 1; x < to - 1; x++) if (random() < 0.5) grid[8][x] = "=";
    for (let x = far + 2; x < far + wide - 2; x++) grid[height - 1][x] = "$";
    grid[height - 2][Math.floor((from + to) / 2)] = "*";
    return lines(grid);
}

// Workings abandoned in a hurry: three galleries, ladders between, timber, boulders and bad air.
function works(random) {
    const width = roll(random, 26, 34), height = 13;
    const grid = walled(width, height, "#");
    const galleries = [1, 5, 9];
    for (const y of galleries) {
        for (let x = 1; x < width - 1; x++) grid[y][x] = grid[y + 1][x] = ".";
        for (let x = roll(random, 3, 6); x < width - 3; x += roll(random, 5, 8)) grid[y][x] = "K";
    }
    for (const y of galleries.slice(0, -1)) {
        const x = roll(random, 2, width - 3);
        for (let to = y; to <= y + 5; to++) grid[to][x] = "|";
    }
    for (const y of galleries) {
        const floor = y + 2;
        for (let x = 2; x < width - 2; x++) {
            if (grid[floor][x] !== "#") continue;
            const draw = random();
            if (draw < 0.1) grid[floor][x] = "$";
            // Cracked right through, over the gallery below.
            else if (draw < 0.16 && y < 9 && grid[floor + 1][x] === "#") grid[floor][x] = grid[floor + 1][x] = "C";
            else if (draw < 0.19) grid[floor][x] = "G";
        }
        // A boulder left on a sleeper, ready to roll.
        const x = roll(random, 4, width - 5);
        if (grid[y + 1][x] === "." && grid[y][x] === ".") {
            grid[y + 1][x] = "#";
            grid[y][x] = "B";
        }
    }
    return lines(grid);
}

const structure = (key, name, rows, draw, mines = true) => ({ key, name, rows, draw, mines });

export const STRUCTURES = [
    structure("city", "The Buried City", [55, 250], city),
    structure("catacombs", "The Catacombs", [60, 250], catacombs),
    structure("metro", "The Old Metro", [50, 250], metro),
    structure("ziggurat", "The Ziggurat", [90, 250], ziggurat),
    structure("cliffHomes", "The Cliff Village", [80, 250], cliffHomes),
    structure("foundry", "The Foundry", [200, 250], foundry, false),
    structure("works", "The Abandoned Works", [45, 250], works)
];
