// Scripted rooms: hand-drawn set pieces, each with one mechanical idea, hidden in every map once.
//
//   #  rock of the layer     .  open air           $  gem in the rock     *  a curio     @  someone
//   B  boulder    R  rubble     L  loose earth    C  cracked earth    F  fractured rock
//   G  gas shale  H  hot rock   I  ice            O  obsidian
//   S  sand       W  water      M  clay that pours
//
// `rows` are where the top of the plan may go. Each plan is walled in by its own edges.
import { config } from "./config.js";
import { EMPTY, ROCK, SAND, SLUMP, WATER, cellIndex } from "./world.js";

export const LAYOUTS = [
    {
        // Boulders sit on the steps: drill beside one and it comes rolling down at you.
        key: "boulderRun", name: "The Boulder Run", rows: [46, 60], plan: [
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
        key: "rubbleGallery", name: "The Rubble Gallery", rows: [28, 44], plan: [
            "#############",
            "##RRRRRRRRR##",
            "#...........#",
            "#.*...$$..@.#",
            "#############"
        ]
    },
    {
        // A hopper of sand over a room: drill the floor of the hopper and the room fills up.
        key: "sandHopper", name: "The Sand Hopper", rows: [40, 52], plan: [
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
        key: "cistern", name: "The Cistern", rows: [56, 70], plan: [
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
        key: "gasLarder", name: "The Gas Larder", rows: [64, 80], plan: [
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
        key: "iceRink", name: "The Ice Rink", rows: [72, 84], plan: [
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
        key: "looseStairs", name: "The Loose Stairs", rows: [11, 20], plan: [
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
        key: "crackedSpan", name: "The Cracked Span", rows: [80, 92], plan: [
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
        key: "furnace", name: "The Furnace", rows: [92, 116], plan: [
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
        key: "chimney", name: "The Chimney", rows: [86, 102], plan: [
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
        key: "clayTrap", name: "The Clay Trap", rows: [20, 36], plan: [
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
        key: "lockbox", name: "The Obsidian Lockbox", rows: [104, 117], plan: [
            "#########",
            "#OOOOOOO#",
            "#O..*..O#",
            "#O$$#$$O#",
            "#OOOGOOO#",
            "#########"
        ]
    }
];

const rocks = {
    B: ROCK.boulder, R: ROCK.rubble, L: ROCK.loose, C: ROCK.crumbly, G: ROCK.gas, H: ROCK.hot, I: ROCK.ice,
    O: ROCK.obsidian
};
const fluids = { S: SAND, W: WATER, M: SLUMP };
const open = ".*@";
const plain = new Set([ROCK.soil, ROCK.clay, ROCK.sandstone, ROCK.granite, ROCK.basalt,
    ROCK.packed, ROCK.limestone, ROCK.slate]);

const layerRock = row => config.rocks.findIndex(rock => rock.fromRow !== undefined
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

// Hides every layout once in the map, apart from each other and from whatever `keep` marks, and
// marks them there too. Returns their cells, the spots for curios and people, and the gems used.
export function placeLayouts(world, random, keep) {
    const result = { cells: [], finds: [], folk: [], slump: [], gems: config.gems.map(() => 0) };
    const between = (low, high) => low + Math.floor(random() * (high - low + 1));
    // Tallest and narrowest rows first: they have the fewest places to go.
    const order = [...LAYOUTS].sort((a, b) => (a.rows[1] - a.rows[0]) - (b.rows[1] - b.rows[0]));
    for (const layout of order) {
        const width = layout.plan[0].length;
        const height = layout.plan.length;
        const [highest, lowest] = layout.rows;
        for (let tries = 0; tries < 3000; tries++) {
            // Out of luck in its own rows, it may stray a little.
            const slack = tries < 2000 ? 0 : 6;
            const top = between(highest, Math.min(lowest + slack, world.rows - 2 - height));
            const left = between(1, world.columns - 1 - width);
            if (crowded(world, keep, left, top, width, height)) continue;
            stamp(world, layout, left, top, random() < 0.5, result);
            // Its own walls close it, so shafts and caves may run right along them.
            for (let row = top; row < top + height; row++) {
                for (let column = left; column < left + width; column++) keep[cellIndex(world, column, row)] = 1;
            }
            break;
        }
    }
    return result;
}

function crowded(world, keep, left, top, width, height) {
    for (let row = top - 1; row <= top + height; row++) {
        for (let column = left - 1; column <= left + width; column++) {
            if (keep[cellIndex(world, column, row)]) return true;
        }
    }
    return false;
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
