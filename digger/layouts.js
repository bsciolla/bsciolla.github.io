// Scripted rooms: hand-drawn set pieces, each with one mechanical idea. None is there at first: they
// are laid in unseen rock as the robot goes down, as many as config.places asks for.
//
//   #  rock of the layer     .  open air           $  gem in the rock     *  a curio     @  someone
//   B  boulder    R  rubble     L  loose earth    C  cracked earth    F  fractured rock
//   G  gas shale  H  hot rock   I  ice            O  obsidian
//   X  icicle     T  thin ice   K  chalk blocks    Q  quartzite    Y  slate
//   =  a plateau  -  the ground as it was, so that no room need be a box
//   S  sand       W  water      M  clay that pours     P  petroleum
//
// `rows` are where the top of the plan may go. A liquid or sand is walled in by the plan itself.
import { config } from "./config.js";
import { EMPTY, FLOOR, OIL, PLATEAU, ROCK, SAND, SLUMP, WATER, cellIndex, isInside, PLAIN as plain, mineAt, ramp } from "./world.js";
import { createRng } from "./rng.js";

export const LAYOUTS = [
    {
        // Ramps down a long gallery, boulders waiting on each: drill beside one and it chases you to the pit.
        key: "boulderRun", name: "The Boulder Run", rows: [130, 150], plan: [
            "--QQ------------",
            "-#B..#----------",
            "-##....##-------",
            "--###B....##----",
            "---####.....##--",
            "----K###B.....##",
            "----K-###.....@#",
            "----K--##..*#.##",
            "----K---##$$#.#-",
            "---------####.#-"
        ]
    },
    {
        // A vaulted arcade under loose cobbles, over broken floors: sprint, and mind the holes.
        key: "rubbleGallery", name: "The Rubble Gallery", rows: [115, 145], plan: [
            "----#RRRR#------",
            "--#RR....RR#----",
            "-#R........R##--",
            "#.....K.....K.R#",
            "#..*..K..@..K..#",
            "####.###.#$$K.##",
            "--#..#--#####.#-",
            "--#$$#------#$#-",
            "--####------###-"
        ]
    },
    {
        // An hourglass: pull the plug and the top bulb buries the bottom one, gems and all.
        key: "sandHopper", name: "The Sand Hopper", rows: [110, 135], plan: [
            "--KKKKKKKKK--",
            "--KSSSSSSSK--",
            "---KSSSSSK---",
            "----KSSSK----",
            "-----KCK-----",
            "----K...K----",
            "---K.....K---",
            "--K.$.*.$.K--",
            "--KKKKKKKKK--"
        ]
    },
    {
        // An aqueduct on pillars over a treasury: one hole in its bed and everything below floods.
        key: "cistern", name: "The Cistern", rows: [112, 140], plan: [
            "YY-----------YY",
            "Y#WWWWWWWWWWW#Y",
            "Y#############Y",
            "..Y...Y...Y....",
            "..Y...Y...Y....",
            "..Y.*.Y@..Y...-",
            "#.Y###Y###Y##.-",
            "#$$$--------$$#",
            "---------------"
        ]
    },
    {
        // Honeycomb cells of gems sealed in shale: one blast opens the next.
        key: "gasLarder", name: "The Gas Larder", rows: [150, 175], plan: [
            "---GGG---GGG---",
            "--G$$$G-G$$$G--",
            "--G$.$GGG$.$G--",
            "---GGG.*.GGG---",
            "--G$.$G#G$.$G--",
            "--G$$$G-G$$$G--",
            "---GGG---GGG---"
        ]
    },
    {
        // A long frozen run under icicles that ends over a drop, with a ledge to catch if you brake late.
        key: "iceRink", name: "The Ice Rink", rows: [322, 370], plan: [
            "--XXXXXXXXXXXXX--",
            "-#.............#-",
            "#...............#",
            "#IIIIIIIIIII....#",
            "###########.....-",
            "-#########..##..-",
            "--------##......#",
            "--------#.*..@..#",
            "--------###$$####"
        ]
    },
    {
        // Two crossing flights of loose earth over one another: take a step, lose the one above.
        key: "looseStairs", name: "The Loose Stairs", rows: [62, 90], plan: [
            "--##.......##--",
            "-#...........#-",
            "#LL.........LL#",
            "#..LL.....LL..#",
            "#....LL.LL....#",
            "#......L......#",
            "#....LL.LL....#",
            "#..LL.....LL..#",
            "#LL...*@....LL#",
            "####$$####$$###"
        ]
    },
    {
        // A broken viaduct over black water, its piers wide apart: drill near a deck and it goes.
        key: "crackedSpan", name: "The Cracked Span", rows: [185, 200], plan: [
            "---------------------",
            "....*...........@....",
            "FFFFF..FFFFFF..FFFFF$",
            "#Y.......#Y.......#Y#",
            "-Y........Y........Y-",
            "-Y........Y........Y-",
            "-Y$.......Y......$$Y-",
            "#YWWWWWWWWYWWWWWWWWY#",
            "-###################-"
        ]
    },
    {
        // Basalt stepping pillars over glowing floor, a water tank hanging above: boil or cross.
        key: "furnace", name: "The Furnace", rows: [225, 245], plan: [
            "---OWWWWWWWO---",
            "---OWWWWWWWO---",
            "----OOO#OOO----",
            "--.............",
            "-.......*....@.",
            "#..Q...QQ..QQQ#",
            "#..Q.$.Q.$.Q..#",
            "#HHQHHHQHHHQHH#",
            "###############"
        ]
    },
    {
        // Offset ledges up a crooked flue: wall jumps, a jetpack, or ladders, and a long way down.
        key: "chimney", name: "The Chimney", rows: [172, 204], plan: [
            "--Q.*$$Q--",
            "--Q.####Q-",
            "--Q#...Q--",
            "---Q...Q--",
            "---Q..#Q--",
            "--Q...Q---",
            "--Q#..Q---",
            "---Q...Q--",
            "---Q..#Q--",
            "--Q...Q---",
            "--Q#..Q---",
            "--Q..@.Q--",
            "--########"
        ]
    },
    {
        // A tilted funnel of wet clay over three chambers, each held by its own cracked plug.
        key: "clayTrap", name: "The Clay Trap", rows: [105, 140], plan: [
            "MMMMMMMMMMMMMMM",
            "#MMMMM#MMMMMMM#",
            "##MMM###MMMMM##",
            "###C#####CCC###",
            "#...#--#......#",
            "#.*.#--#..*...#",
            "#.$.####..#..$#",
            "##..........###",
            "-#####$$#####--"
        ]
    },
    {
        // A black diamond-shaped vault hung over a pit, open only at its gassy keel.
        key: "lockbox", name: "The Obsidian Lockbox", rows: [225, 240], plan: [
            "-----OOO------",
            "---OO.*.OO----",
            "--O...#...O---",
            "-O$$..#..$$O--",
            "--OO..#..OO---",
            "----OOGOO-----",
            "--...........-",
            "-.............",
            "--###$$$###---"
        ]
    },
    {
        // Sunken pools between crooked stepping stones: one spark from a charge and it all burns.
        key: "tarPit", name: "The Tar Pit", rows: [202, 215], plan: [
            "----.........----",
            "--.....@.......--",
            "-..$...#......$.-",
            "..##...##...##...",
            ".#PP#.#PP#.#PP#.-",
            "#PPPP#PPPP#PPPP#-",
            "-#PP#-#PP#$#PP#--",
            "--##---##---##---"
        ]
    },
    {
        // Petroleum in a cracked belly over hot plates: break the seal and run.
        key: "tarFurnace", name: "The Tar Furnace", rows: [230, 245], plan: [
            "----#PPPPP#-----",
            "--##PPPPPPP##---",
            "--#PPPPPPPPP#---",
            "---####C####----",
            "--.............-",
            "#..*.......$$..#",
            "#..Q..QQQ......#",
            "#HHH..QQQ..HHH.#",
            "################"
        ]
    },
    {
        // Butts, baffles and a sand trap: an old practice tunnel with the prizes at the far end.
        key: "firingRange", name: "The Firing Range", rows: [95, 130], plan: [
            "----------------------",
            "..K.....K.....K..$$#--",
            "..K..#..K..#..K..$$#--",
            "*....#.....#.....###--",
            "###..K..#..K..#.####--",
            "--#SSS..#SSS..#SS#----",
            "--####################"
        ]
    },
    {
        // A round stone egg, hollow, its lining all gems.
        key: "geode", name: "The Geode", rows: [70, 230], plan: [
            "-----QQQQ-----",
            "---QQ$$$$QQ---",
            "--Q$$....$$Q--",
            "-Q$$......$$Q-",
            "-Q$...##...$Q-",
            "-Q$$.*##..$$Q-",
            "--Q$$$..$$$Q--",
            "---QQ$$$$QQ---",
            "-----QQQQ-----"
        ]
    },
    {
        // A drowned colonnade under a ceiling of cracked slabs: knock a pillar and see.
        key: "sunkenHall", name: "The Sunken Hall", rows: [150, 200], plan: [
            "--FFFFFFFFFFFFFF--",
            "-FFFFFFFFFFFFFFFF-",
            "#..K....K....K...#",
            "...K....K....K....",
            ".@.K....K....K..*.",
            "##WK#WW#K#WW#KWW##",
            "#WWWWWWWKWWWWWWWW#",
            "##$$#####$$####$$#"
        ]
    },
    {
        // Boulders on cracked brackets over a slalom of posts.
        key: "boulderShelf", name: "The Boulder Shelf", rows: [140, 170], plan: [
            "---#B##B##B##---",
            "--#B.#B.#B.#B#--",
            "--C..C..C..C..--",
            "..C..C..C..C...-",
            "................",
            "..#...#...#...#.",
            "..#.*.#...#...#.",
            "###$$###$$$####-"
        ]
    },
    {
        // Arches of thin ice over a crevasse: they hold for a heartbeat.
        key: "iceBridge", name: "The Ice Bridge", rows: [322, 370], plan: [
            "----XXX--XXX----",
            "..*..........@..",
            "###TTTT..TTTT###",
            "##..........-.##",
            "###..TTTTTT..###",
            "-##..........##-",
            "--##.TT..TT.##--",
            "---#..$$$$..#---",
            "---##WWWWWW##---",
            "----########----"
        ]
    },
    {
        // A stepped pyramid full of sand above a buried court of gems.
        key: "sandTreasury", name: "The Sand Treasury", rows: [130, 200], plan: [
            "------KSK------",
            "-----KSSSK-----",
            "----KSSSSSK----",
            "---KSSSSSSSK---",
            "--KKKLKKKLKKK--",
            ".......#.......",
            "..$$...#..$$@..",
            "-K###..*..###K-",
            "--KKKKKKKKKKK--"
        ]
    },
    {
        // A round tank over a fire grate: crack it and the steam throws you.
        key: "boiler", name: "The Boiler", rows: [220, 240], plan: [
            "----YYYYY-----",
            "--YYWWWWWYY---",
            "-YWWWWWWWWWY--",
            "-YWWWWWWWWWY--",
            "--YYYYCYYYY---",
            "..............",
            ".$....*.....$.",
            "-#HH.###.HH#--",
            "-############-"
        ]
    },
    {
        // A lattice tower over a well of oil, with platforms half rotted away.
        key: "derrick", name: "The Old Derrick", rows: [205, 225], plan: [
            "-----K.K-----",
            "----K.*.K----",
            "----K=K=K----",
            "---K..K..K---",
            "---K.K.K.K---",
            "--K==...==K--",
            "--K...K...K--",
            "-K..K...K..K-",
            "-K#GG###GG#K-",
            "--#PPPPPPP#--",
            "--#########--"
        ]
    },
    {
        // A cathedral of hanging ice. Walk softly: run, and they fall behind you.
        key: "icicleHall", name: "The Icicle Hall", rows: [322, 370], plan: [
            "---XXXXXXXXXXXX----",
            "--X.XX.XXXX.XX.X---",
            "-#..X...XX...X..#--",
            "#.................-",
            "..................-",
            "..$.....@......$..-",
            ".II#IIIIIIIIII#II.-",
            "-##TTT####TTT###---",
            "---...####...------",
            "---####--####------"
        ]
    },
    {
        // A thin skin over freezing water, and what sank is still down there.
        key: "frozenLake", name: "The Frozen Lake", rows: [322, 370], plan: [
            "----XXX----XXX------",
            "..*..............@..",
            "#TTTTTTTTTTTTTTTTTT#",
            "#WWWWWWWWWWWWWWWWWW#",
            "##WWWWWW##WWWWWWWW##",
            "-##WWWW####WWWWWW##-",
            "--##$$##--##$$$$##--",
            "----##------####----"
        ]
    },
    {
        // A crooked split in the ice, ledges of it giving way, icicles all the way down.
        key: "crevasse", name: "The Crevasse", rows: [322, 370], plan: [
            "..*......XX--",
            "###TT..##..#-",
            "-##...###..##",
            "--#X.XX#...#-",
            "--#..TT...##-",
            "-##...##.X#--",
            "-#TT..X#..#--",
            "-##.....T.##-",
            "--##X.##...#-",
            "---#..TT..##-",
            "---##.$$$.#--",
            "----#######--"
        ]
    }
];

const rocks = {
    B: ROCK.boulder, R: ROCK.rubble, L: ROCK.loose, C: ROCK.crumbly, G: ROCK.gas, H: ROCK.hot, I: ROCK.ice,
    O: ROCK.obsidian,
    X: ROCK.icicle, T: ROCK.thinice, K: ROCK.chalk, Q: ROCK.quartzite, Y: ROCK.slate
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
            if (mark === "-") continue;
            world.fluid[index] = 0;
            world.crack[index] = 0;
            world.built[index] = 0;
            world.gem[index] = 0;
            if (open.includes(mark) || mark in fluids || mark === "=") {
                world.rock[index] = EMPTY;
                if (mark === "=") world.built[index] = PLATEAU;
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

// How many rooms there should be above a row: few at first.
export function placesWanted(row, columns) {
    const { cellsPerPlace, fromRow } = config.places;
    let rows = 0;
    for (let at = fromRow; at < row; at++) rows += ramp(at, fromRow);
    return Math.floor(rows * columns / cellsPerPlace);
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
        const wanted = placesWanted(bottom, world.columns);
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
