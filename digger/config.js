// Every number of the plan lives here.
export const config = {
    columns: 64,
    rows: 576,
    cellSize: 48,
    viewWidth: 800,
    viewHeight: 600,
    hudHeight: 32,
    flashMs: 600,
    minFrameMs: 10,             // a fast screen skips frames evenly: 120 Hz draws every other one

    // The base is a few cells of the surface row, in the middle of the map. It is a solid platform.
    baseFirstColumn: 31,
    baseLastColumn: 33,

    // Values per upgrade level, starting at level 0.
    upgrades: {
        motors: [188, 169, 151, 132, 113, 94],    // ms per cell
        drill: [180, 158, 136, 114, 92, 70],      // ms per hit
        cargo: [12, 18, 24, 30, 38, 46],          // slots for minerals and gems
        hull: [100, 120, 140, 160, 180, 200],     // hull points
        armour: [1, 1.5, 2, 3, 4, 5.5],           // all damage taken is divided by this
        shocks: [6, 7, 8, 9, 10, 11],             // safe fall, in cells
        jump: [2.3, 3.3, 4.3],                    // cells, with D held; a tap goes about a third as high
        claws: [0, 800, 1200, 1800, 2500, Infinity], // ms of sliding down walls in one use; 0: none
        jetpack: [0, 700, 1000, 1400],            // ms of thrust in one use
        laser: [0, 4, 7, 10, 14],                 // shots
        lamp: [[4, 8], [5, 10], [6, 12]],         // sight through rock, and along open air
        shield: [8, 4, 0]                         // hull lost per second touching hot rock
    },
    wallJumps: [0, 1, 2, 3, 5, Infinity],         // jumps off walls in one use of the claws, per level
    drillPower: [1, 1, 1, 2, 3, 4],               // hits each strike of the drill counts for, per level
    // How many times the claws' wall jumps and the jetpack work before going back to the base, per
    // level. A use starts at the first wall jump, or burst, and ends on landing; sliding down a wall is
    // free. The top level has no limit.
    uses: { claws: [0, 3, 4, 6, 8, Infinity], jetpack: [0, 3, 6, Infinity] },
    laser: { range: 8, cooldownMs: 350 },
    upgradeCosts: [40, 120, 300, 700, 1500],      // tracks with 5 levels
    ownUpgradeCosts: { armour: [150, 500, 1500, 3500, 8000], claws: [300, 600, 1200, 2500, 5000], jetpack: [200, 600, 1500], laser: [300, 500, 900, 1600] },
    shortUpgradeCosts: [200, 900],                // tracks with 2 levels
    obsidianDrillLevel: 3,

    items: {
        kit: { price: 60, max: 3, repair: 40 },
        charge: { price: 40, max: 5, fuseMs: 2000 },
        ladder: { price: 30, max: 5, length: 10 },   // cells
        plateau: { price: 30, max: 5, length: 10 },
        teleporter: { price: 90, max: 3 }   // a pair, any distance apart
    },
    startLadders: 2,            // walls can't be climbed at first
    repairPrice: 1,             // per hull point, at the base
    rescueFee: 25,              // plus 1 per row of depth
    wreckedHull: 25,
    lives: 3,
    permadeath: false,          // production switch: losing the last life then wipes the save
    // The harder worlds, chosen with a new one: this many times the damage. Their lives are not given
    // back, so that losing the last one ends the game.
    difficulties: {
        hard: { damage: 2, lives: 3 },
        nightmare: { damage: 3, lives: 3 }
    },

    // The robot moves freely, off the grid. Lengths are in cells and speeds in cells per second.
    body: { half: 0.37, head: 0.4, feet: 0.5 },   // from its centre to its sides, top and bottom
    physics: {
        gravity: 40,            // on the way up of a jump,
        fallGravity: 22,        // and on the way down: a fall builds up gently
        maxFall: 17,
        accelMs: 420,           // from rest to full speed,
        decelMs: 220,           // from full speed to rest once the arrow is let go,
        turnMs: 160,            // and to skid to a stop when turning back
        airControl: 0.85,       // share of the push left in the air,
        airDrag: 0.35,          // and of the braking: momentum carries
        slideSpeed: 3.5,        // fastest fall while sliding down a wall,
        slideBrake: 45,         // which a faster fall is slowed to at this rate, not at once
        kickLockMs: 170,        // after a wall kick, the arrow back to that wall is ignored this long
        iceGrip: 0.47,          // share of the push that bites on ice,
        iceBrake: 0.4,          // and of the braking once the arrow is let go
        climbSpeed: 3.4,        // up and down a ladder
        jetSpeed: 5.1,          // upwards, once the jetpack has got it going
        jetAccel: 51,
        cutJump: 3,             // times the gravity once D is let go on the way up
        coyoteMs: 90,           // a jump still works this long after leaving an edge,
        bufferMs: 130,          // or when pressed this long before landing
        nudge: 10,              // speed at which it is guided round a corner
        reach: 0.05,            // a wall this close is touched,
        gripReach: 0.3,         // and one this close can be gripped
        splash: 0.3             // share of a fall's speed kept on entering water
    },
    fallDamage: { first: 20, perCell: 15 },
    blastDamage: { gas: 35, charge: 40, oil: 35 },
    chainDelayMs: 300,
    rubble: { damage: 25, shakeMs: 800, fallMs: 90, triggerDepth: 4 },

    // Icicles come down on whoever stands under them, or runs past. Thin ice gives way underfoot.
    icicle: { damage: 30, shakeMs: 420, triggerDepth: 9, noisy: 3 },   // cells a second that sets off the next ones
    thinice: { shakeMs: 550 },
    chillPerSecond: 5,          // hull lost in water with ice around,
    chillFromRow: 320,          // in the Frozen Deep and below only

    // Loose earth looks like soil, but caves in once there is nothing under it.
    loose: { damage: 10, shakeMs: 450, buryMs: 1500, struggleMs: 250 },   // each key press frees it that much sooner

    // Cracked packed earth looks like packed earth, and comes down like loose earth, only harder.
    crumbly: { damage: 20, shakeMs: 700 },

    // Fractured rock. Each tremor adds to its stress, and at `breaks` it gives way.
    tremor: {
        breaks: 12,
        near: 4,                // nothing further than this from the robot is shaken
        settled: 6,             // stress left in a slab that has fallen
        hit: 1, broke: 2,       // what drilling adds, within `reach` cells (one more for hard rock)
        reach: 2,
        blast: 6, blastReach: 4,
        slam: 3, slamReach: 3,
        showMs: 450             // a shaken crack trembles for this long
    },
    slab: { damage: 35, shakeMs: 900, smashFrom: 2 },     // cells of fall before it smashes through
    boulder: { damage: 30, shakeMs: 500, rollMs: 240, roll: 3, momentum: 7 },   // rolls slower than the robot drives
    soak: { everyMs: 1500, chance: 0.25 },                // water weakening the earth beside it
    steam: { everyMs: 200, hissMs: 700, reach: 2.5, damage: 8, lift: 9 },

    fluidStepMs: 70,
    waterDropReach: 16,         // water flows sideways towards a drop this close, or under more water,
    sandDropReach: 3,           // and sand slides off a heap towards one this close
    waterSlowdown: 2,
    washMs: 3000,               // time in water that costs one gem
    saveEveryMs: 30000,

    // The first visit to a zone pays its bonus. `danger` multiplies all damage taken there.
    zones: [
        { name: "Topsoil", danger: 1, fromRow: 1, bonus: 0 },
        { name: "Clay beds", danger: 1.3, fromRow: 41, bonus: 100 },
        { name: "Sandstone", danger: 1.8, fromRow: 91, bonus: 300 },
        { name: "Basalt", danger: 2.4, fromRow: 216, bonus: 800 },
        { name: "Drowned Galleries", danger: 3.2, fromRow: 256, bonus: 1500, note: "Water everywhere. Mind your cargo." },
        { name: "Frozen Deep", danger: 4.2, fromRow: 320, bonus: 2000, note: "Icicles, thin ice and freezing water. Walk softly." },
        { name: "Oil Fields", danger: 5.6, fromRow: 384, bonus: 2600, note: "Petroleum and hot rock. Do not mix." },
        { name: "Shattered Depths", danger: 7.5, fromRow: 448, bonus: 3200, note: "Everything here is cracked." },
        { name: "The Dark", danger: 10, fromRow: 512, bonus: 4000, note: "Your lamp barely reaches. The riches are here." }
    ],

    // The mines under the basalt, top to bottom, each from its row to the next one's. Every cave,
    // pocket and patch count is for that mine alone. `lamp` scales the sight of the robot there, and
    // `rooms` are the scripted layouts it gets.
    mines: [
        {
            rock: "marble", beds: ["schist", "chalk"], fromRow: 255, caves: 26, caveSize: [30, 90], flooded: 0.6, shafts: 6, water: 12, sand: 14,
            voids: { cracks: 8, chasms: 2, combs: 4, slices: 4, seams: 6 },
            gas: 10, crumbly: 55, rubble: 55, boulders: 60, fractures: 65, rooms: ["sunkenHall", "sandTreasury", "cistern", "boiler", "geode", "saltStalls", "lockGates", "wishingWell", "sieve"]
        },
        {
            rock: "permafrost", beds: ["shale", "conglomerate"], fromRow: 319, caves: 22, caveSize: [25, 70], shafts: 20, iceFloors: true, ice: 45,
            flooded: 0.45, icicles: 260, voids: { cracks: 10, chasms: 4, combs: 5, slices: 6, seams: 3 },
            water: 6, sand: 8, crumbly: 65, rubble: 65, boulders: 70, fractures: 35, rooms: ["iceRink", "iceBridge", "icicleHall", "frozenLake", "crevasse", "geode", "chimney", "skiJump"]
        },
        {
            rock: "tarstone", beds: ["shale", "sandrock"], fromRow: 383, caves: 20, caveSize: [25, 75], shafts: 8, hot: 22, gas: 28, oil: 34,
            voids: { cracks: 10, chasms: 3, combs: 8, slices: 4, seams: 4 },
            crumbly: 70, rubble: 75, boulders: 80, fractures: 80, rooms: ["tarPit", "tarFurnace", "derrick", "furnace", "gasLarder", "magazine", "barrow", "foundry"]
        },
        {
            rock: "gneiss", beds: ["schist", "quartzite"], fromRow: 447, caves: 28, caveSize: [25, 75], shafts: 10, sand: 10, gas: 10,
            voids: { cracks: 18, chasms: 4, combs: 5, slices: 10, seams: 2 },
            crumbly: 80, rubble: 85, boulders: 100, fractures: 250, rooms: ["crackedSpan", "rubbleGallery", "boulderShelf", "boulderRun", "lockbox", "saltStalls", "anvil", "pegboard", "bellTower"]
        },
        {
            rock: "darkstone", beds: ["quartzite", "conglomerate"], fromRow: 511, caves: 17, caveSize: [25, 85], shafts: 12, lamp: 0.5, hot: 24,
            voids: { cracks: 10, chasms: 2, combs: 5, slices: 5, seams: 3 },
            gas: 24, sand: 16, water: 8, crumbly: 95, rubble: 95, boulders: 120, fractures: 120,
            rooms: ["lockbox", "geode", "firingRange", "clayTrap", "furnace", "anvil", "barrow", "plankWalk", "foundry"]
        }
    ],

    // Lift stations: platforms under the base's columns, on the floor of these rows. Once reached, one
    // recharges, and takes the robot up to the base and back.
    liftPointerRows: 12,        // an arrow points to a station this many rows above or below
    lifts: [175, 260, 324, 388, 452, 516],

    // Animals that dig near the robot. One may appear every `everyMs`, at least `near` and at most `far`
    // cells off, up to `most` at a time; it is forgotten beyond `despawn`. `push` and `hop` are the speeds
    // the robot is thrown at. Each kind lives between two rows, takes `stepMs` a cell, is `length` cells
    // long, chews rock of up to `hits` and leaves after `life` cells. Those that do `damage` also bring
    // the roof down every `collapseEvery` cells.
    critters: {
        everyMs: 3500, most: 1,
        everyRows: 34,              // and no more than one in each such stretch of depth: under three screens
        near: 8, far: 14, despawn: 28, cooldownMs: 1200, push: 9, hop: 7,
        kinds: [
            { key: "worm", rows: [60, 260], stepMs: 420, length: 5, hits: 3, life: 45, damage: 0 },
            { key: "mouse", rows: [110, 260], stepMs: 170, length: 2, hits: 4, life: 60, damage: 0 },
            { key: "mole", rows: [150, 264], stepMs: 300, length: 2, hits: 4, life: 50, damage: 0 },
            { key: "rockworm", rows: [265, 574], stepMs: 330, length: 8, hits: 11, life: 60, damage: 20, collapseEvery: 5 },
            { key: "gnawer", rows: [310, 574], stepMs: 200, length: 3, hits: 11, life: 70, damage: 12, collapseEvery: 7 },
            { key: "borer", rows: [390, 574], stepMs: 380, length: 3, hits: 11, life: 55, damage: 25, collapseEvery: 4 }
        ]
    },

    // Ids in world.rock are the position here plus one. Only the layers have rows.
    // Soft rocks are the ones a gas explosion breaks.
    rocks: [
        { key: "soil", drawings: 8, name: "Soil", hits: 1, soft: true, fromRow: 1, toRow: 90, color: 0x8b5a2b },
        { key: "sandstone", drawings: 8, name: "Sandstone", hits: 4, fromRow: 91, toRow: 215, color: 0xc2833e },
        { key: "basalt", drawings: 8, name: "Basalt", hits: 11, fromRow: 216, toRow: 254, color: 0x49506a },
        { key: "clay", drawings: 8, name: "Clay", hits: 2, soft: true, color: 0x8c5c38 },
        { key: "granite", drawings: 8, name: "Granite", hits: 7, color: 0x8a8a90 },
        { key: "rubble", name: "Rubble", hits: 1, soft: true, color: 0x8f8072 },
        { key: "ice", name: "Ice", hits: 2, soft: true, color: 0xbfe6f5 },
        { key: "gas", name: "Gas shale", hits: 3, color: 0x4a5236 },
        { key: "hot", name: "Hot rock", hits: 6, color: 0x4a1f17 },
        { key: "obsidian", name: "Obsidian", hits: 15, color: 0x2e1d42 },
        { key: "loose", drawings: 8, name: "Loose earth", hits: 1, soft: true, color: 0x80552f },
        { key: "packed", drawings: 8, name: "Packed earth", hits: 3, soft: true, color: 0x7d5230 },
        { key: "limestone", drawings: 8, name: "Limestone", hits: 3, color: 0xb9ab8c },
        { key: "slate", drawings: 8, name: "Slate", hits: 6, color: 0x46505c },
        { key: "crumbly", drawings: 8, name: "Cracked earth", hits: 3, soft: true, color: 0x7d5230 },
        { key: "boulder", name: "Boulder", hits: 5, color: 0x77716a },
        // The ground of the deep mines, below.
        { key: "marble", drawings: 8, name: "Marble", hits: 6, deep: true, fromRow: 255, toRow: 318, color: 0x9aa6b2 },
        { key: "permafrost", drawings: 8, name: "Permafrost", hits: 7, deep: true, fromRow: 319, toRow: 382, color: 0x5d93a6 },
        { key: "tarstone", drawings: 8, name: "Tarstone", hits: 8, deep: true, fromRow: 383, toRow: 446, color: 0x40361f },
        { key: "gneiss", drawings: 8, name: "Gneiss", hits: 9, deep: true, fromRow: 447, toRow: 510, color: 0x74555f },
        { key: "darkstone", drawings: 8, name: "Darkstone", hits: 11, deep: true, fromRow: 511, toRow: 574, color: 0x2b2438 },
        // Beds within the layers and the mines, laid in patches.
        { key: "schist", drawings: 8, name: "Schist", hits: 5, color: 0x626f66 },
        { key: "sandrock", drawings: 8, name: "Sandrock", hits: 2, soft: true, color: 0xc98e66 },
        { key: "shale", drawings: 8, name: "Shale", hits: 3, soft: true, color: 0x5a4a42 },
        { key: "conglomerate", drawings: 8, name: "Conglomerate", hits: 5, color: 0x7b6450 },
        { key: "quartzite", drawings: 8, name: "Quartzite", hits: 9, color: 0xb9a3a6 },
        { key: "chalk", drawings: 8, name: "Chalk", hits: 2, soft: true, color: 0xd8d3c2 },
        { key: "icicle", name: "Icicle", hits: 1, soft: true, color: 0xdff4ff },
        { key: "thinice", name: "Thin ice", hits: 1, soft: true, color: 0x9fd4ee }
    ],

    // What the robot takes home. Minerals come in veins and are the daily bread; gems are rare finds.
    // Saves hold the positions in this list: add at the end.
    gems: [
        { key: "quartz", name: "Quartz", value: 7, count: 100, fromRow: 1, toRow: 120, color: 0xf1f5f9 },
        { key: "amethyst", name: "Amethyst", value: 18, count: 90, fromRow: 30, toRow: 170, color: 0xb266ff },
        { key: "emerald", name: "Emerald", value: 39, count: 70, fromRow: 80, toRow: 220, color: 0x2ecc71 },
        { key: "ruby", name: "Ruby", value: 77, count: 64, fromRow: 140, toRow: 254, color: 0xff3b4e },
        { key: "diamond", name: "Diamond", value: 161, count: 52, fromRow: 200, toRow: 254, color: 0x6ff3ff },
        { key: "coal", name: "Coal", mineral: true, value: 3, count: 600, fromRow: 1, toRow: 100, color: 0x26262b },
        { key: "copper", name: "Copper", mineral: true, value: 5, count: 520, fromRow: 16, toRow: 140, color: 0xd9773f },
        { key: "iron", name: "Iron", mineral: true, value: 9, count: 480, fromRow: 70, toRow: 200, color: 0xa8482f },
        { key: "silver", name: "Silver", mineral: true, value: 18, count: 320, fromRow: 120, toRow: 254, color: 0xc9d3dc },
        { key: "gold", name: "Gold", mineral: true, value: 34, count: 180, fromRow: 180, toRow: 254, color: 0xffc933 },
        // Only in the deep mines.
        { key: "platinum", name: "Platinum", mineral: true, value: 56, count: 800, fromRow: 256, toRow: 574, color: 0xbfe8df },
        { key: "opal", name: "Opal", value: 231, count: 90, fromRow: 256, toRow: 446, color: 0xff8ad1 },
        { key: "starstone", name: "Starstone", value: 455, count: 90, fromRow: 390, toRow: 574, color: 0xffe066 }
    ],

    generation: {
        borderWave: 3,              // layer borders wander up to this many rows up or down
        // Flat patches of another rock, laid in this order.
        lenses: [
            { rock: "chalk", count: 30, rows: [24, 120], halfWidth: [2, 6], halfHeight: [1, 2] },
            { rock: "sandrock", count: 50, rows: [30, 140], halfWidth: [2, 7], halfHeight: [1, 2] },
            { rock: "shale", count: 46, rows: [60, 200], halfWidth: [4, 9], halfHeight: [0, 1] },
            { rock: "conglomerate", count: 40, rows: [70, 210], halfWidth: [2, 6], halfHeight: [1, 3] },
            { rock: "schist", count: 56, rows: [120, 254], halfWidth: [3, 9], halfHeight: [1, 2] },
            { rock: "quartzite", count: 30, rows: [160, 254], halfWidth: [2, 5], halfHeight: [1, 2] },
            { rock: "clay", count: 185, rows: [2, 200], halfWidth: [2, 5], halfHeight: [0, 1] },
            { rock: "packed", count: 56, rows: [4, 90], halfWidth: [1, 4], halfHeight: [0, 2] },
            { rock: "limestone", count: 52, rows: [56, 180], halfWidth: [3, 7], halfHeight: [0, 2] },
            { rock: "slate", count: 60, rows: [120, 254], halfWidth: [3, 8], halfHeight: [0, 1] }
        ],
        // Each ground shows up in patches before it takes over, and after.
        mix: [
            { rock: "sandstone", count: 30, rows: [45, 90], halfWidth: [2, 6], halfHeight: [0, 2] },
            { rock: "soil", count: 45, rows: [91, 160], halfWidth: [2, 6], halfHeight: [0, 2] },
            { rock: "basalt", count: 45, rows: [150, 215], halfWidth: [2, 5], halfHeight: [0, 2] },
            { rock: "sandstone", count: 30, rows: [216, 254], halfWidth: [2, 6], halfHeight: [0, 2] }
        ],
        looseRows: [20, 80],
        loosePatches: 26,
        crumblyRows: [12, 90],
        crumblyPatches: 16,
        slumpFromRow: 62,
        slumps: 55,                 // pockets of clay that pours like sand, inside clay lenses
        slumpSize: [3, 9],
        fractures: 200,             // patches of fractured rock, more of them the deeper you go
        fractureSize: [3, 10],
        fractureFromRow: 100,
        boulders: 45,               // set in the walls and ceilings of caves
        boulderFromRow: 120,
        graniteBoulders: 140,        // more of them the deeper you go
        graniteSize: [3, 12],
        graniteFromRow: 40,
        // Sandstone and basalt get more of what falls: cracked earth buried in the rock, rubble in cave
        // ceilings and boulders. The basalt also gets caves of its own.
        lower: [
            { rows: [105, 135], crumbly: 6, rubble: 14, boulders: 16 },
            { rows: [136, 175], crumbly: 16, rubble: 30, boulders: 40 },
            { rows: [176, 254], crumbly: 30, rubble: 50, boulders: 65, caves: 9, caveSize: [25, 70] }
        ],
        // Cracks, chasms, honeycombs, slices and seams (voids.js) between rows.
        voids: [
            { rows: [150, 175], cracks: 4, combs: 4, slices: 2, seams: 2 },
            { rows: [182, 250], cracks: 7, chasms: 1, combs: 4, slices: 4, seams: 3 }
        ],
        gemCluster: [1, 2],
        veinCluster: [3, 8],
        caveGemBias: 2,             // gems are this many times likelier next to cave air
        screenCells: 300,           // a screen, when counting them
        screensPerFind: 10,         // at most one curio, and one person, for this many screens of map
        pockets: 60,                // closed sand and water pockets, about half each
        pocketSize: [4, 15],
        oilPockets: 36,             // petroleum: it goes up when it meets hot rock
        oilFromRow: 200,
        sandFromRow: 60,
        waterFromRow: 110,
        baseClearance: 5,           // no hazard or pocket this close to the base
        chambers: [45, 60],
        chamberSize: [20, 150],
        shafts: [9, 12],
        firstCaveRows: [8, 14],
        rubbleFromRow: 90,          // no cobbles overhead above it
        rampRows: 130,              // a danger is sparse where it starts, and at full strength this far down
        calmAbove: 100,             // caves are no bigger than calmSize above it, then grow with depth
        calmSize: 40,
        deepDropFromRow: 165,        // above it, no open drop is deeper than the starting safe fall
        iceRows: [150, 230],
        gasFromRow: 140,
        gasSeams: 50,
        hotFromRow: 215,
        hotPatches: 40,
        vaults: [8, 12],
        vaultRows: [200, 250],
        vaultGems: [3, 5]
    },

    // Scripted places (layouts.js) are laid band by band, ahead of the robot, in rock not yet seen.
    places: {
        cellsPerPlace: 250,     // the density aimed for; the map is full a little before that
        gemShare: 0.55,         // of the gem spots drawn in a place, those that get one
        bandRows: 16,
        fromRow: 40,            // none above
        ahead: 30               // rows below the robot laid in advance, further than it can see
    },

    colors: {
        sky: 0x8ecae6,
        base: 0x2a9d8f,
        tunnel: 0x241b14,
        fog: 0x0b0a09,
        floor: 0x0d0d10,
        sand: 0xe0c27a,
        water: 0x2f7fd0,
        oil: 0x17100c,
        robot: 0xf4d35e,
        drill: 0xd9d9d9,
        outline: 0x222222,
        hud: 0x111111
    }
};
