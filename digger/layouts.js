// Scripted rooms: hand-drawn set pieces, each with one mechanical idea. None is there at first: they
// are laid in unseen rock as the robot goes down, as many as config.places asks for.
//
//   #  rock of the layer     .  open air           $  gem in the rock     *  a curio     @  someone
//   B  boulder    R  rubble     L  loose earth    C  cracked earth    F  fractured rock
//   G  gas shale  H  hot rock   I  ice            O  obsidian
//   S  sand       W  water      M  clay that pours     P  petroleum
//
// `rows` are where the top of the plan may go. Each plan is walled in by its own edges.
import { config } from "./config.js";
import { EMPTY, FLOOR, OIL, ROCK, SAND, SLUMP, WATER, cellIndex, isInside, PLAIN as plain, mineAt } from "./world.js";
import { createRng } from "./rng.js";

export const LAYOUTS = [
    {
        // Boulders sit on the steps: drill beside one and it comes rolling down at you.
        key: "boulderRun", name: "The Boulder Run", rows: [92, 120], plan: [
            "##############",
            "#B...........#",
            "##.B.........#",
            "####..B......#",
            "#######.B....#",
            "#########.@.*#",
            "##########$$##"
        ]
    },
    {
        // A ceiling of cobbles over a walkway: stroll under it and it comes down. Sprint.
        key: "rubbleGallery", name: "The Rubble Gallery", rows: [56, 88], plan: [
            "#############",
            "##RRRRRRRRR##",
            "#...........#",
            "#.*...$$..@.#",
            "#############"
        ]
    },
    {
        // A hopper of sand over a room: drill the floor of the hopper and the room fills up.
        key: "sandHopper", name: "The Sand Hopper", rows: [80, 104], plan: [
            "###########",
            "#SSSSSSSSS#",
            "#SSSSSSSSS#",
            "###########",
            "#.........#",
            "#.$..*..$.#",
            "###########"
        ]
    },
    {
        // A tank over a treasury: breach it and the water washes your haul away.
        key: "cistern", name: "The Cistern", rows: [112, 140], plan: [
            "###########",
            "#WWWWWWWWW#",
            "#WWWWWWWWW#",
            "###########",
            "#.........#",
            "#$$..@..$$#",
            "###########"
        ]
    },
    {
        // Gems boxed in gas shale. Drill in and it hurts; a charge from a distance does not.
        key: "gasLarder", name: "The Gas Larder", rows: [128, 160], plan: [
            "#########",
            "#GGGGGGG#",
            "#G$$#$$G#",
            "#G$.*.$G#",
            "#GGGGGGG#",
            "#########"
        ]
    },
    {
        // A long sheet of ice that ends in a ledge, under a ceiling that would rather not be there.
        key: "iceRink", name: "The Ice Rink", rows: [144, 168], plan: [
            "####RRRR#######",
            "#.............#",
            "#IIIIIIIII....#",
            "#########.....#",
            "#########.....#",
            "#########.@.*.#",
            "###############"
        ]
    },
    {
        // A staircase of loose earth: walk underneath and it is no longer a staircase.
        key: "looseStairs", name: "The Loose Stairs", rows: [22, 40], plan: [
            "##########",
            "#.....*..#",
            "#.....####",
            "#...LL...#",
            "#.LL.....#",
            "#L.....@.#",
            "##########"
        ]
    },
    {
        // A cracked bridge over a flooded drop: drill near it and it lets go. Bring a plateau.
        key: "crackedSpan", name: "The Cracked Span", rows: [160, 184], plan: [
            "##############",
            "#..........$$#",
            "#..........*@#",
            "#FFFFFFFFFF###",
            "#..........###",
            "#..........###",
            "#..........$$#",
            "#WWWWWWWWWW###",
            "##############"
        ]
    },
    {
        // Glowing floor with stepping gaps, under a water tank. Guess what water does to hot rock.
        key: "furnace", name: "The Furnace", rows: [192, 232], plan: [
            "###########",
            "#WWWWWWWWW#",
            "###########",
            "#.........#",
            "#.*..$$@..#",
            "#HHH.HHH.H#",
            "###########"
        ]
    },
    {
        // Ten cells straight up to the loot: claws, a jetpack, a ladder or a lot of patience.
        key: "chimney", name: "The Chimney", rows: [172, 204], plan: [
            "######",
            "#.*$$#",
            "#.####",
            "#.####",
            "#.####",
            "#.####",
            "#.####",
            "#.####",
            "#.####",
            "#.####",
            "#..@.#",
            "######"
        ]
    },
    {
        // Pouring clay held up by one cracked patch of floor.
        key: "clayTrap", name: "The Clay Trap", rows: [40, 72], plan: [
            "###########",
            "#MMMMMMMMM#",
            "#MMMMMMMMM#",
            "#####C#####",
            "#.........#",
            "#.$.*.*.$.#",
            "###########"
        ]
    },
    {
        // A strongbox no drill or charge gets through, except for its one gassy plug.
        key: "lockbox", name: "The Obsidian Lockbox", rows: [208, 234], plan: [
            "#########",
            "#OOOOOOO#",
            "#O..*..O#",
            "#O$$#$$O#",
            "#OOOGOOO#",
            "#########"
        ]
    },
    {
        key: "tarPit", name: "The Tar Pit", rows: [104, 150], plan: [
            "###########",
            "#..$...$..#",
            "#.#######.#",
            "#PPPPPPPPP#",
            "###########"
        ]
    },
    {
        key: "tarFurnace", name: "The Tar Furnace", rows: [192, 232], plan: [
            "###########",
            "#PPPPPPPPP#",
            "####C######",
            "#.........#",
            "#.*..$$...#",
            "#HHH###HHH#",
            "###########"
        ]
    },
    {
        key: "firingRange", name: "The Firing Range", rows: [24, 90], plan: [
            "##############",
            "#..........$$#",
            "#..........$$#",
            "#*.........###",
            "####......####",
            "####SSSSSS####",
            "##############"
        ]
    },
    {
        key: "geode", name: "The Geode", rows: [40, 230], plan: [
            "#########",
            "##$$$$$##",
            "#$.....$#",
            "#$..*..$#",
            "##$$$$$##",
            "#########"
        ]
    },
    {
        key: "sunkenHall", name: "The Sunken Hall", rows: [72, 200], plan: [
            "############",
            "#FFFFFFFFFF#",
            "#FFFFFFFFFF#",
            "#..........#",
            "#..........#",
            "#.$..@...$.#",
            "############"
        ]
    },
    {
        key: "boulderShelf", name: "The Boulder Shelf", rows: [60, 160], plan: [
            "#########",
            "#B.B.B.B#",
            "##C#C#C##",
            "#.......#",
            "#.......#",
            "#$$.*.$$#",
            "#########"
        ]
    },
    {
        key: "iceBridge", name: "The Ice Bridge", rows: [56, 180], plan: [
            "############",
            "#..........#",
            "#IIII..IIII#",
            "#..........#",
            "#..$$*.$$..#",
            "############"
        ]
    },
    {
        key: "sandTreasury", name: "The Sand Treasury", rows: [48, 200], plan: [
            "#########",
            "#SSSSSSS#",
            "#SSSSSSS#",
            "###L#L###",
            "#.......#",
            "#$$.@.$$#",
            "#########"
        ]
    },
    {
        key: "boiler", name: "The Boiler", rows: [190, 232], plan: [
            "#########",
            "#WWWWWWW#",
            "#WWWWWWW#",
            "####C####",
            "#.......#",
            "#.$.*.$.#",
            "#HH###HH#",
            "#########"
        ]
    },
    {
        key: "derrick", name: "The Old Derrick", rows: [104, 180], plan: [
            "#######",
            "#PPPPP#",
            "#PPPPP#",
            "##G#G##",
            "#.$*$.#",
            "#######"
        ]
    }
];

const rocks = {
    B: ROCK.boulder, R: ROCK.rubble, L: ROCK.loose, C: ROCK.crumbly, G: ROCK.gas, H: ROCK.hot, I: ROCK.ice,
    O: ROCK.obsidian
};
const fluids = { S: SAND, W: WATER, M: SLUMP, P: OIL };
const open = ".*@";

const layerRock = row => config.rocks.findLastIndex(rock => rock.fromRow !== undefined
    && row >= rock.fromRow && row <= rock.toRow) + 1 || ROCK.basalt;

// A gem that belongs at this depth, preferably not the one next door.
function gemFor(world, column, row, turn) {
    const fitting = config.gems.map((gem, n) => ({ gem, id: n + 1 }))
        .filter(({ gem }) => !gem.mineral && row >= gem.fromRow && row <= gem.toRow);
    const beside = [-1, 1, -world.columns, world.columns].map(step => world.gem[cellIndex(world, column, row) + step]);
    for (let n = 0; n < fitting.length; n++) {
        const { id } = fitting[(turn + n) % fitting.length];
        if (!beside.includes(id)) return id;
    }
    return fitting[0]?.id ?? 1;
}

// Draws a plan into the map with its top left corner at (left, top), mirrored or not.
export function stamp(world, layout, left, top, mirrored, result) {
    const width = layout.plan[0].length;
    let turn = 0;
    layout.plan.forEach((line, y) => {
        for (let x = 0; x < width; x++) {
            const mark = line[mirrored ? width - 1 - x : x];
            const column = left + x;
            const row = top + y;
            const index = cellIndex(world, column, row);
            result.cells.push(index);
            world.fluid[index] = 0;
            world.crack[index] = 0;
            world.built[index] = 0;
            world.gem[index] = 0;
            if (open.includes(mark) || mark in fluids) {
                world.rock[index] = EMPTY;
                if (mark in fluids) world.fluid[index] = fluids[mark];
                if (mark === "M") result.slump.push(index);
                if (mark === "*") result.finds.push(index);
                if (mark === "@") result.folk.push(index);
            } else if (mark in rocks) {
                world.rock[index] = rocks[mark];
            } else {
                if (!plain.has(world.rock[index])) world.rock[index] = layerRock(row);
                if (mark === "F") world.crack[index] = 1;
                if (mark === "$") {
                    const id = gemFor(world, column, row, turn++);
                    world.gem[index] = id;
                    result.gems[id - 1]++;
                }
            }
        }
    });
    world.places.push({ key: layout.key, left, top, width, height: layout.plan.length, seen: false });
}

// Whether a room would go in rock the player has never seen, clear of everything else.
function free(world, left, top, width, height) {
    if (top < 1 || top + height > world.rows - 1) return false;
    for (let row = top - 1; row <= top + height; row++) {
        for (let column = left - 1; column <= left + width; column++) {
            if (!isInside(world, column, row)) return false;
            const index = cellIndex(world, column, row);
            const rock = world.rock[index];
            if (world.revealed[index] || world.built[index] || world.find[index] || world.folk[index]
                || rock === ROCK.obsidian || rock === FLOOR) return false;
        }
    }
    // Lift stations stay as they are.
    if (left <= config.baseLastColumn + 1 && left + width >= config.baseFirstColumn - 1
        && config.lifts.some(row => top <= row + 1 && top + height >= row - 2)) return false;
    return world.places.every(other => left > other.left + other.width || left + width < other.left
        || top > other.top + other.height || top + height < other.top);
}

// A curio, or someone, still unseen at about the same depth moves into a room's spot for one: the
// map holds no more of them than before.
function bring(world, grid, spot, random) {
    const row = Math.floor(spot / world.columns);
    const spare = [];
    grid.forEach((id, index) => {
        if (id && !world.revealed[index] && Math.abs(Math.floor(index / world.columns) - row) <= 24
            && !inPlace(world, index)) spare.push(index);
    });
    if (!spare.length) return;
    const from = spare[Math.floor(random() * spare.length)];
    grid[spot] = grid[from];
    grid[from] = 0;
}

function inPlace(world, index) {
    const column = index % world.columns;
    const row = Math.floor(index / world.columns);
    return world.places.some(({ left, top, width, height }) => column >= left && column < left + width
        && row >= top && row < top + height);
}

// Lays one room with its top in the rows given: the least used kind that belongs there and fits.
function layOne(world, random, bandTop, bandRows, result) {
    const between = (low, high) => low + Math.floor(random() * (high - low + 1));
    const used = key => world.places.filter(place => place.key === key).length;
    const slack = 12;
    const mine = mineAt(bandTop);   // the deep mines name theirs
    const order = LAYOUTS
        .filter(({ key, rows: [highest, lowest] }) => mine ? mine.rooms.includes(key)
            : bandTop + bandRows > highest - slack && bandTop <= lowest + slack)
        .map(layout => ({ layout, rank: used(layout.key) + random() }))
        .sort((a, b) => a.rank - b.rank);
    for (const { layout } of order) {
        const width = layout.plan[0].length;
        const height = layout.plan.length;
        for (let tries = 0; tries < 80; tries++) {
            const top = between(bandTop, bandTop + bandRows - 1);
            const left = between(1, world.columns - 1 - width);
            if (top < config.places.fromRow || !free(world, left, top, width, height)) continue;
            stamp(world, layout, left, top, random() < 0.5, result);
            return true;
        }
    }
    return false;
}

// Lays the rooms of every band down to `toRow` not done yet, as many as bring the map up to the
// density wanted. Returns the cells drawn over.
export function layPlaces(world, toRow) {
    const { cellsPerPlace, bandRows, fromRow } = config.places;
    const result = { cells: [], finds: [], folk: [], slump: [], gems: config.gems.map(() => 0) };
    while (world.placedTo < Math.min(toRow, world.rows)) {
        const top = world.placedTo;
        world.placedTo += bandRows;
        const random = createRng((world.seed ^ Math.imul(top + 1, 0x9e3779b1)) >>> 0);
        const bottom = Math.min(world.placedTo, world.rows);
        const wanted = Math.floor(Math.max(0, bottom - fromRow) * world.columns / cellsPerPlace);
        // A band that was passed over is made up for, but not all in one place.
        let most = Math.ceil(bandRows * world.columns / cellsPerPlace);
        while (most-- > 0 && world.places.length < wanted) {
            const finds = result.finds.length;
            const folk = result.folk.length;
            if (!layOne(world, random, top, bandRows, result)) break;
            for (const spot of result.finds.slice(finds)) bring(world, world.find, spot, random);
            for (const spot of result.folk.slice(folk)) bring(world, world.folk, spot, random);
        }
    }
    return result.cells;
}

// The layout the robot has just walked into for the first time, by name, or null.
export function enterPlace(world, robot) {
    const place = world.places.find(({ left, top, width, height, seen }) => !seen
        && robot.column > left && robot.column < left + width - 1
        && robot.row >= top && robot.row < top + height - 1);
    if (!place) return null;
    place.seen = true;
    return LAYOUTS.find(layout => layout.key === place.key).name;
}
