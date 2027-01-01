// Scripted places: hand-drawn rooms here, each with one mechanical idea, and the geological formations
// of formations.js and buildings of structures.js, drawn afresh each time. None is there at first:
// they are laid in unseen rock as the robot goes down, as many as config.places asks for.
//
//   #  rock of the layer     .  open air           $  gem in the rock     *  a curio     @  someone
//   B  boulder    R  rubble     L  loose earth    C  cracked earth    F  fractured rock
//   G  gas shale  H  hot rock   I  ice            O  obsidian
//   X  icicle     T  thin ice   K  chalk blocks    Q  quartzite    Y  slate
//   =  a plateau  |  a ladder   -  the ground as it was, so that no room need be a box
//   A  sandrock   E  shale      N  granite      J  limestone     U  conglomerate
//   S  sand       W  water      M  clay that pours     P  petroleum
//
// `rows` are where the top of the plan may go. A liquid or sand is walled in by the plan itself.
import { config } from "./config.js";
import { EMPTY, FLOOR, LADDER, OIL, PLATEAU, ROCK, SAND, SLUMP, WATER, cellIndex, isInside, PLAIN as plain, mineAt, ramp } from "./world.js";
import { createRng } from "./rng.js";
import { FORMATIONS } from "./formations.js";
import { STRUCTURES } from "./structures.js";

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
        key: "sandHopper", name: "The Sand Hopper", rows: [95, 190], plan: [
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
        key: "looseStairs", name: "The Loose Stairs", rows: [45, 110], plan: [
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
    },
    {
        // Pillars under a cracked roof: every one drilled brings more of it down.
        key: "saltStalls", name: "The Salt Stalls", rows: [90, 200], plan: [
            "--FFFFFFFFFFFFFFFF--",
            "--FFFFFFFFFFFFFFFF--",
            "#..J...J...J...J...#",
            "...J...J...J...J....",
            "...J.*.J...J.@.J....",
            "##$$###$$###$$###$##"
        ]
    },
    {
        // Three basins in steps over their own gems: breach one and it fills what is below.
        key: "lockGates", name: "The Lock Gates", rows: [110, 200], plan: [
            "...............---",
            "#WWWW#.........---",
            "#WWWW#.........---",
            "#$$$$#WWWW#....---",
            "-----#WWWW#....---",
            "-----#$$$$#WWWW#..",
            "----------#WWWW#..",
            "----------#$$$$#*.",
            "----------########"
        ]
    },
    {
        // A great weight on two cracked legs. The gems are right under it.
        key: "anvil", name: "The Anvil", rows: [120, 230], plan: [
            "--FFFFFFFFFF--",
            "--FFNNNNNNFF--",
            "--FF......FF--",
            "...F......F...",
            "...F..*...F...",
            "###$$$##$$$###"
        ]
    },
    {
        // Shelves of gas shale packed with gems: one charge sets off the lot.
        key: "magazine", name: "The Powder Magazine", rows: [150, 240], plan: [
            "JJJJJJJJJJJJJJ",
            "J$G$G$G$G$G$GJ",
            "J............J",
            "JGG.GG.GG.GG.J",
            "J$$.$$.$$.$$.J",
            ".....*.......J",
            "JJJJJJJJJJJJJJ"
        ]
    },
    {
        // Boulders on stubs over a field of pegs, and the prizes where they all end up.
        key: "pegboard", name: "The Peg Board", rows: [130, 220], plan: [
            "--B..B..B..B--",
            "--#..#..#..#--",
            "..............",
            "..N...N...N...",
            "..............",
            "....N...N...N.",
            "..............",
            "..N...N...N...",
            "......*.......",
            "###$$$##$$$###"
        ]
    },
    {
        // Baths of pouring clay on rotten floors, over a dry cellar.
        key: "mudBaths", name: "The Mud Baths", rows: [55, 180], plan: [
            "..................",
            ".*..........@.....",
            "##MMMM##MMMM##MM##",
            "##MMMM##MMMM##MM##",
            "##CC####CC####C###",
            "#................#",
            "#$$....$$$....$$$#",
            "##################"
        ]
    },
    {
        // A dry-looking shaft with plank landings, and coins under a lot of water.
        key: "wishingWell", name: "The Wishing Well", rows: [50, 200], plan: [
            "--JJ....JJ--",
            "--J......J--",
            "--J......J--",
            "--J===...J--",
            "--J......J--",
            "--J...*..J--",
            "--J...===J--",
            "--J......J--",
            "--J......J--",
            "--J===...J--",
            "--J......J--",
            "--JWWWWWWJ--",
            "--JWWWWWWJ--",
            "--J$$$$$$J--",
            "--JJJJJJJJ--"
        ]
    },
    {
        // Down the ice with no brakes, and something glinting past the jump.
        key: "skiJump", name: "The Ski Jump", rows: [322, 370], plan: [
            "..................",
            "II................",
            "##II..............",
            "###III............",
            "#####IIIII....*...",
            "##########...###..",
            "##########...#####",
            "##########$$$#####"
        ]
    },
    {
        // The bell is a boulder, and the beam it sits on is cracked. Ring at your own risk.
        key: "bellTower", name: "The Bell Tower", rows: [100, 220], plan: [
            "JJJJJJJJJ",
            "J...B...J",
            "J|.CCC..J",
            "J|......J",
            "J|......J",
            "J|..#...J",
            "J|......J",
            "J|......J",
            "J|......J",
            "J|.....*.",
            "JJ$$$$$JJ"
        ]
    },
    {
        // A tomb with two loads of sand over the way to it.
        key: "barrow", name: "The Sleeper's Barrow", rows: [120, 240], plan: [
            "---#SSSS#----#SSSS#---",
            "---##SS##----##SS##---",
            "JJJJJCCJJJJJJJJCCJJJJJ",
            "......................",
            "......................",
            "JJJJJJJJJJFFJJJJJJJJJJ",
            "----J$$$......$$$J----",
            "----J$$$..*...$$$J----",
            "----JJJJJJJJJJJJJJ----"
        ]
    },
    {
        // A floor of sand on chalk bars: every bar drilled lets a column through.
        key: "sieve", name: "The Sieve", rows: [70, 180], plan: [
            "-#SSSSSSSSSSSS#-",
            "-#SSSSSSSSSSSS#-",
            "-##K#K#K#K#K#K#-",
            "#..............#",
            "................",
            "...*..........@.",
            "#$$#$$#$$#$$#$$#"
        ]
    },
    {
        // Planks down a deep tank. The water at the bottom is kinder than it looks.
        key: "plankWalk", name: "The Plank Walk", rows: [60, 200], plan: [
            "................",
            "....*...........",
            "##====..====..##",
            "##............##",
            "##............##",
            "##......=.....##",
            "##............##",
            "##....====....##",
            "##............##",
            "##............##",
            "##WWWWWWWWWWWW##",
            "##$$$$$$$$$$$$##",
            "################"
        ]
    },
    ...FORMATIONS,
    ...STRUCTURES
];

const rocks = {
    B: ROCK.boulder, R: ROCK.rubble, L: ROCK.loose, C: ROCK.crumbly, G: ROCK.gas, H: ROCK.hot, I: ROCK.ice,
    O: ROCK.obsidian,
    X: ROCK.icicle, T: ROCK.thinice, K: ROCK.chalk, Q: ROCK.quartzite, Y: ROCK.slate,
    A: ROCK.sandrock, E: ROCK.shale, N: ROCK.granite, J: ROCK.limestone, U: ROCK.conglomerate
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

// The lines of a place, drawn for about the row given if it isn't drawn by hand.
export const planOf = (layout, random, row) => layout.plan ?? layout.draw(random, row);

// Draws a plan into the map with its top left corner at (left, top), mirrored or not. Of its `$`,
// config.places.gemShare get a gem. Gems already in plain rock that stays are left there.
export function stamp(world, layout, left, top, mirrored, result, plan = planOf(layout, createRng(world.seed), top)) {
    const width = plan[0].length;
    const { gemShare } = config.places;
    let spots = 0;
    let laid = 0;
    plan.forEach((line, y) => {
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
            if (open.includes(mark) || mark in fluids || mark === "=" || mark === "|") {
                world.gem[index] = 0;
                world.rock[index] = EMPTY;
                if (mark === "=") world.built[index] = PLATEAU;
                if (mark === "|") world.built[index] = LADDER;
                if (mark in fluids) world.fluid[index] = fluids[mark];
                if (mark === "M") result.slump.push(index);
                if (mark === "*") result.finds.push(index);
                if (mark === "@") result.folk.push(index);
            } else if (mark in rocks) {
                world.rock[index] = rocks[mark];
                if (!plain.has(rocks[mark])) world.gem[index] = 0;
            } else {
                if (!plain.has(world.rock[index])) {
                    world.rock[index] = layerRock(row);
                    world.gem[index] = 0;
                }
                if (mark === "F") world.crack[index] = 1;
                if (mark === "$" && Math.ceil(++spots * gemShare) > laid) {
                    const id = gemFor(world, column, row, laid++);
                    world.gem[index] = id;
                    result.gems[id - 1]++;
                }
            }
        }
    });
    world.places.push({ key: layout.key, left, top, width, height: plan.length, seen: false });
}

// Where a room can go: in rock the player has never seen, clear of everything else. Looks over the
// rows given once, and answers with a test of any rectangle whose top left corner is in them.
function roomFinder(world, first, last) {
    const { columns } = world;
    const top = Math.max(0, first);
    const height = Math.min(world.rows, last + 1) - top;
    const blocked = new Uint8Array(columns * height);
    const block = (left, from, right, to) => {
        for (let row = Math.max(from, top); row <= Math.min(to, top + height - 1); row++) {
            blocked.fill(1, (row - top) * columns + Math.max(left, 0), (row - top) * columns + Math.min(right, columns - 1) + 1);
        }
    };
    for (let index = top * columns; index < (top + height) * columns; index++) {
        const rock = world.rock[index];
        if (world.revealed[index] || world.built[index] || world.find[index] || world.folk[index]
            || rock === ROCK.obsidian || rock === FLOOR) blocked[index - top * columns] = 1;
    }
    for (const other of world.places) {
        block(other.left, other.top, other.left + other.width - 1, other.top + other.height - 1);
    }
    // Lift stations stay as they are.
    for (const row of config.lifts) block(config.baseFirstColumn - 1, row - 2, config.baseLastColumn + 1, row + 1);
    // sums[y][x]: how many blocked cells are above and left of (x, y), so any rectangle is four lookups.
    const wide = columns + 1;
    const sums = new Int32Array(wide * (height + 1));
    for (let y = 0; y < height; y++) {
        for (let x = 0; x < columns; x++) {
            sums[(y + 1) * wide + x + 1] = blocked[y * columns + x]
                + sums[y * wide + x + 1] + sums[(y + 1) * wide + x] - sums[y * wide + x];
        }
    }
    // Whether the rectangle, and one cell all round it, is free.
    return (left, row, across, down) => {
        const x0 = left - 1, x1 = left + across + 1, y0 = row - 1 - top, y1 = row + down + 1 - top;
        if (x0 < 0 || x1 > columns || y0 < 0 || y1 > height || row < 1 || row + down > world.rows - 1) return false;
        return sums[y1 * wide + x1] - sums[y0 * wide + x1] - sums[y1 * wide + x0] + sums[y0 * wide + x0] === 0;
    };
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

const tallest = 20;   // no place is taller than this

// Lays one room with its top in the rows given: the least used kind that belongs there and fits.
function layOne(world, random, bandTop, bandRows, result) {
    const between = (low, high) => low + Math.floor(random() * (high - low + 1));
    const used = key => world.places.filter(place => place.key === key).length;
    const slack = 12;
    const mine = mineAt(bandTop);   // the deep mines name theirs
    const order = LAYOUTS
        .filter(({ key, mines, rows: [highest, lowest] }) => mine ? mines || mine.rooms.includes(key)
            : bandTop + bandRows > highest - slack && bandTop <= lowest + slack)
        .map(layout => ({ layout, rank: used(layout.key) + random() }))
        .sort((a, b) => a.rank - b.rank);
    const free = roomFinder(world, bandTop - 1, bandTop + bandRows + tallest);
    for (const { layout } of order) {
        const plan = planOf(layout, random, bandTop);
        const width = plan[0].length;
        const height = plan.length;
        const spots = [];
        for (let top = Math.max(bandTop, config.places.fromRow); top < bandTop + bandRows; top++) {
            for (let left = 1; left <= world.columns - 1 - width; left++) {
                if (free(left, top, width, height)) spots.push({ left, top });
            }
            // Near the highest there is, so that places pack together.
            if (spots.length && top >= spots[0].top + 2) break;
        }
        if (!spots.length) continue;
        // Up against something, rather than leaving a gap too narrow to use.
        const beside = (spot, step) => spots.some(other => other.top === spot.top && other.left === spot.left + step);
        const snug = spots.filter(spot => !beside(spot, -1) || !beside(spot, 1));
        const { left, top } = snug[between(0, snug.length - 1)];
        stamp(world, layout, left, top, random() < 0.5, result, plan);
        return true;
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
