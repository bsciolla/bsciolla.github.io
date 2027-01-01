// Geological formations: large patches of patterned ground, drawn afresh each time in the marks of
// layouts.js. Stripes and rings of hard and soft rock make some ways through far quicker than others,
// and what runs between them punishes whoever drills without looking.
//
// Each `draw(random, row)` gives the lines of a plan, for a patch laid at about that row.

export const roll = (random, low, high) => low + Math.floor(random() * (high - low + 1));
export const oneOf = (random, list) => list[Math.floor(random() * list.length)];
export const canvas = (width, height, mark) => Array.from({ length: height }, () => Array(width).fill(mark));
export const lines = grid => grid.map(row => row.join(""));

// The hard stripe: slate near the top, where the drill is still weak, then quartzite.
const hard = row => row < 150 ? "Y" : "Q";

const sides = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const corners = [...sides, [1, 1], [-1, 1], [1, -1], [-1, -1]];

// A patch with ragged edges, painted cell by cell, in a skin of plain rock that holds whatever pours.
function patch(random, width, height, paint) {
    const edge = length => {
        let at = roll(random, 0, 2);
        return Array.from({ length }, () => at = Math.max(0, Math.min(2, at + roll(random, -1, 1))));
    };
    const top = edge(width), bottom = edge(width), left = edge(height), right = edge(height);
    const inside = (x, y) => x >= 0 && x < width && y >= 0 && y < height
        && y >= top[x] && y < height - bottom[x] && x >= left[y] && x < width - right[y];
    return lines(canvas(width, height, "-").map((line, y) => line.map((_, x) => {
        if (!inside(x, y)) return "-";
        return sides.every(([dx, dy]) => inside(x + dx, y + dy)) ? paint(x, y) : "#";
    })));
}

// A rectangle of one mark in a wall of plain rock.
export function walled(width, height, mark = ".") {
    const grid = canvas(width, height, mark);
    for (const line of grid) line[0] = line[width - 1] = "#";
    grid[0].fill("#");
    grid[height - 1].fill("#");
    return grid;
}

// Level stripes: a crawl space to hurry along, and a bed of sand or water to keep out of.
function layerCake(random, row) {
    const runs = row > 110 && random() < 0.5 ? "W" : "S";
    const beds = [hard(row), "A", "A", ".", "N", "K", runs, "#"];
    const shift = roll(random, 0, beds.length - 1);
    return patch(random, roll(random, 18, 25), roll(random, 11, 14), (x, y) => {
        const bed = (y + shift) % beds.length;
        if (bed === 2 && x % 4 === 1) return "$";
        if (bed === 3 && x % 7 === 0) return hard(row);   // a pillar
        return beds[bed];
    });
}

// Upright stripes: quick ways down, shafts with a plug every few cells, and columns of sand.
function organPipes(random, row) {
    const pipes = ["A", "A", hard(row), ".", "N", "S", "Y", "J", "J"];
    const shift = roll(random, 0, pipes.length - 1);
    return patch(random, roll(random, 18, 25), roll(random, 11, 15), (x, y) => {
        const pipe = (x + shift) % pipes.length;
        if (pipes[pipe] === "." && y % 5 === 0) return "K";
        if (pipe === 7 && y % 3 === 1) return "$";
        return pipes[pipe];
    });
}

// Slanting beds: a stair two cells wide runs down each, beside cracked slabs and a thread of sand.
function tiltedBeds(random, row) {
    const beds = [hard(row), ".", ".", "J", "A", "F", "N", "S", "E", "E"];
    const slope = random() < 0.5 ? 1 : -1;
    const shift = roll(random, 0, beds.length - 1);
    return patch(random, roll(random, 18, 24), roll(random, 11, 13), (x, y) => {
        const bed = (x + slope * y + shift + 100 * beds.length) % beds.length;
        if (bed === 4 && y % 4 === 0) return "$";
        return beds[bed];
    });
}

// Beds bent into waves, with a passage that rides them and cracked earth lying on its soft roof.
function folds(random, row) {
    const beds = [hard(row), "C", "A", ".", ".", "N", "K", "U"];
    const phase = roll(random, 0, 24);
    const shift = roll(random, 0, beds.length - 1);
    return patch(random, roll(random, 20, 27), roll(random, 11, 14), (x, y) => {
        const bed = (y + Math.round(2.5 * Math.sin((x + phase) / 4)) + shift + beds.length) % beds.length;
        if (bed === 2 && x % 5 === 0) return "$";
        return beds[bed];
    });
}

// Zigzag beds: the passage through them is a stair up and down and up.
function chevrons(random, row) {
    const beds = [hard(row), "A", ".", ".", "N", "K", "E"];
    const phase = roll(random, 0, 9);
    return patch(random, roll(random, 18, 24), roll(random, 11, 13), (x, y) => {
        const bed = (y + Math.abs((x + phase) % 10 - 5)) % beds.length;
        if (bed === 5 && x % 3 === 0) return "$";
        return beds[bed];
    });
}

// Skins one inside the other round a hollow heart: sand, soft rock, a moat of air, gas, hard stone.
function onion(random, row) {
    const across = roll(random, 9, 10), down = 7;
    const width = 2 * across + 1, height = 2 * down + 1;
    const inside = (x, y) => x >= 0 && x < width && y >= 0 && y < height
        && ((x - across) / (across + 0.5)) ** 2 + ((y - down) / (down + 0.5)) ** 2 <= 1;
    // How many cells in from the outside, corners counted, so that every skin is whole.
    const depth = canvas(width, height, 0);
    for (let layer = 1; layer <= down + 1; layer++) {
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                if (inside(x, y) && (layer === 1 || corners.every(([dx, dy]) => depth[y + dy]?.[x + dx] >= layer - 1))) {
                    depth[y][x] = layer;
                }
            }
        }
    }
    const skins = [null, "#", "S", "A", ".", row < 140 ? "K" : "G", hard(row)];
    const grid = depth.map(line => line.map(layer => layer === 0 ? "-" : skins[layer] ?? "."));
    // The heart has a floor of gems, and something lying on it.
    const floor = [];
    for (let y = height - 2; y > 0; y--) {
        for (let x = 0; x < width; x++) {
            if (depth[y][x] >= skins.length && depth[y + 1][x] < skins.length) floor.push([x, y + 1]);
        }
    }
    for (const [x, y] of floor) grid[y][x] = "$";
    if (floor.length) {
        const [x, y] = oneOf(random, floor);
        grid[y - 1][x] = random() < 0.5 ? "*" : "@";
    }
    return lines(grid);
}

// Blocks like a chess board: every other one is hard, and the rest could hold anything.
function chequers(random, row) {
    const across = roll(random, 5, 6), down = roll(random, 3, 4);
    const stone = random() < 0.5 ? hard(row) : "N";
    const kinds = [".", "K", "A", "S", row < 100 ? "L" : "C", "J"];
    const grid = walled(across * 3 + 2, down * 3 + 2, stone);
    for (let j = 0; j < down; j++) {
        for (let i = 0; i < across; i++) {
            if ((i + j) % 2 === 0) continue;
            const kind = oneOf(random, kinds);
            for (let y = 0; y < 3; y++) {
                for (let x = 0; x < 3; x++) grid[1 + j * 3 + y][1 + i * 3 + x] = kind === "J" && y === 1 ? "$" : kind;
            }
        }
    }
    return lines(grid);
}

// Level beds, broken: one side has slipped, and the break itself is rotten and gaping.
function fault(random, row) {
    const beds = [hard(row), "A", "J", "K", "N"];
    const width = roll(random, 19, 25), height = roll(random, 11, 13);
    const from = roll(random, 5, width - 12), slope = 0.4 + random() * 0.4;
    const drop = roll(random, 2, 3);
    return patch(random, width, height, (x, y) => {
        const off = x - from - Math.round(y * slope);
        if (off === 0) return "F";
        if (off === 1) return ".";
        const bed = (y + (off > 1 ? drop : 0)) % beds.length;
        if (bed === 2 && x % 4 === 0) return "$";
        return beds[bed];
    });
}

// A wall of stone driven aslant through soft beds, gems baked along it, with one rotten place.
function dyke(random, row) {
    const width = roll(random, 18, 22), height = roll(random, 11, 13);
    const from = roll(random, 5, width - 13), slope = 0.3 + random() * 0.5;
    const breach = roll(random, 3, height - 4);
    const wall = row < 200 ? "N" : "O";
    const beds = ["A", "A", "J", "E"];
    return patch(random, width, height, (x, y) => {
        const off = x - from - Math.round(y * slope);
        if (off === 0 || off === 1) return Math.abs(y - breach) <= 1 ? "F" : wall;
        if ((off === -1 || off === 2) && y % 2 === 0) return "$";
        return beds[y % beds.length];
    });
}

// Standing prisms of rock, cracked at the foot, with slots between them.
function causeway(random) {
    const prisms = roll(random, 6, 8);
    const width = prisms * 3 + 1, height = roll(random, 11, 13);
    const grid = walled(width, height);
    let top = roll(random, 3, height - 5);
    const tops = Array.from({ length: prisms }, () =>
        top = Math.max(3, Math.min(height - 4, top + (random() < 0.5 ? -1 : 1) * roll(random, 1, 3))));
    tops.forEach((from, n) => {
        const x = 1 + n * 3;
        for (let y = from; y < height - 1; y++) {
            grid[y][x] = grid[y][x + 1] = y === height - 2 && random() < 0.4 ? "F" : "N";
        }
        if (random() < 0.4) grid[from][x + roll(random, 0, 1)] = "$";
        if (random() < 0.25) grid[1][x] = "R";
        if (n < prisms - 1) {
            for (let y = Math.max(from, tops[n + 1]) + 3; y < height - 1; y++) grid[y][x + 2] = "#";
        }
    });
    return lines(grid);
}

// Honeycomb: chalk walls, quick to drill, round cells of air, sand, gas and gems.
function hive(random, row) {
    const across = 3, down = 3;
    const grid = walled(across * 6 + 4, down * 4 + 1, "K");
    const kinds = [".", ".", "S", "A", row < 140 ? "E" : "G", "$"];
    for (let j = 0; j < down; j++) {
        for (let i = 0; i < across; i++) {
            const left = 1 + i * 6 + (j % 2) * 3;
            const kind = oneOf(random, kinds);
            for (let y = 0; y < 3; y++) {
                for (let x = 0; x < 5; x++) {
                    const gem = kind === "$" && y === 2 && x % 2 === 0;
                    grid[j * 4 + 1 + y][left + x] = kind === "$" ? (gem ? "$" : "K") : kind;
                }
            }
        }
    }
    return lines(grid);
}

// Burrows: floors of little chambers joined by passages, each floor a short shaft from the next.
function warren(random) {
    const width = roll(random, 19, 25), floors = roll(random, 2, 3);
    const grid = walled(width, floors * 4 + 1, "E");
    let visitor = roll(random, 0, floors - 1);
    for (let floor = 0; floor < floors; floor++) {
        const y = floor * 4 + 1;
        const rooms = [];
        for (let x = roll(random, 1, 3); x + 3 < width - 1; x += roll(random, 7, 9)) rooms.push(x);
        for (let x = rooms[0]; x < rooms.at(-1) + 3; x++) grid[y + 1][x] = ".";
        for (const x of rooms) {
            for (let dx = 0; dx < 3; dx++) grid[y][x + dx] = grid[y + 1][x + dx] = ".";
            if (random() < 0.35) grid[y][x + 2] = "R";
            if (random() < 0.5) grid[y + 2][x + 1] = "$";
        }
        if (floor === visitor) grid[y + 1][oneOf(random, rooms) + 1] = "@";
        if (floor < floors - 1) {
            const x = oneOf(random, rooms) + roll(random, 0, 2);
            grid[y + 2][x] = grid[y + 3][x] = ".";
        }
    }
    // Nobody stands over a shaft.
    grid.forEach((line, y) => line.forEach((mark, x) => {
        if (mark === "@" && grid[y + 1][x] === ".") grid[y + 1][x] = "#";
    }));
    return lines(grid);
}

// Rings of passage inside one another, each with one door, round a strongroom. The hard walls make the
// long way round the quick one.
function labyrinth(random, row) {
    const width = 2 * roll(random, 10, 12) + 1, height = 15;
    const grid = walled(width, height);
    const middle = Math.floor(width / 2);
    let side = random() < 0.5 ? 0 : 1;
    for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
            const ring = Math.min(x, y, width - 1 - x, height - 1 - y);
            if (ring % 2 === 0) grid[y][x] = hard(row);
        }
    }
    for (const ring of [2, 4, 6]) {
        const y = (side++ % 2) ? ring : height - 1 - ring;
        grid[y][middle + roll(random, -2, 2)] = ".";
    }
    // Ladders up the long sides.
    for (const ring of [1, 3, 5]) {
        for (let y = ring; y < height - ring; y++) grid[y][ring] = grid[y][width - 1 - ring] = "|";
    }
    // The strongroom's floor, doors left alone, and what lies in it clear of where a door can be.
    for (let x = 7; x < width - 7; x++) if (grid[height - 7][x] !== ".") grid[height - 7][x] = "$";
    grid[height - 8][7] = "*";
    return lines(grid);
}

// A long low cavern with teeth: stumps to clamber over and loose stone hanging, sometimes a pool.
function karst(random) {
    const width = roll(random, 18, 25), height = roll(random, 8, 10);
    const grid = walled(width, height);
    const pool = random() < 0.5;
    if (pool) grid[height - 2].fill("W", 1, width - 1);
    for (let x = roll(random, 2, 4); x < width - 2; x += roll(random, 2, 4)) {
        for (let y = height - 2, tall = roll(random, 1, 4); tall > 0; y--, tall--) grid[y][x] = "J";
        if (random() < 0.4) grid[height - 2][x + 1] = "$";
    }
    for (let x = 1; x < width - 1; x++) {
        if (random() < 0.3) grid[1][x] = "R";
    }
    return lines(grid);
}

const formation = (key, name, rows, draw) => ({ key, name, rows, draw, mines: true });

export const FORMATIONS = [
    formation("layerCake", "The Layer Cake", [45, 250], layerCake),
    formation("organPipes", "The Organ Pipes", [45, 250], organPipes),
    formation("tiltedBeds", "The Tilted Beds", [45, 250], tiltedBeds),
    formation("folds", "The Folds", [45, 250], folds),
    formation("chevrons", "The Herringbone", [45, 250], chevrons),
    formation("onion", "The Onion", [90, 250], onion),
    formation("chequers", "The Chequers", [45, 250], chequers),
    formation("fault", "The Fault", [60, 250], fault),
    formation("dyke", "The Dyke", [120, 250], dyke),
    formation("causeway", "The Giant's Steps", [70, 250], causeway),
    formation("hive", "The Honeycomb", [60, 250], hive),
    formation("warren", "The Warren", [45, 250], warren),
    formation("labyrinth", "The Labyrinth", [70, 250], labyrinth),
    formation("karst", "The Dragon's Teeth", [70, 250], karst)
];
