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
        shocks: [6, 7, 8, 9, 10, 11],             // safe fall, in cells
        jump: [2.3, 3.3, 4.3],                    // cells, with D held; a tap goes about a third as high
        claws: [0, 800, 1200, 1800, 2500, Infinity], // ms of sliding down walls in one use; 0: none
        jetpack: [0, 700, 1000, 1400],            // ms of thrust in one use
        laser: [0, 4, 7, 10, 14],                 // shots
        lamp: [[4, 8], [5, 10], [6, 12]],         // sight through rock, and along open air
        shield: [8, 4, 0]                         // hull lost per second touching hot rock
    },
    wallJumps: [0, 1, 2, 3, 5, Infinity],         // jumps off walls in one use of the claws, per level
    // How many times claws and jetpack work before going back to the base, per level. A use starts on
    // leaving the ground and ends on landing. The top level has no limit.
    uses: { claws: [0, 3, 4, 6, 8, Infinity], jetpack: [0, 3, 6, Infinity] },
    laser: { range: 8, cooldownMs: 350 },
    upgradeCosts: [40, 120, 300, 700, 1500],      // tracks with 5 levels
    ownUpgradeCosts: { claws: [300, 600, 1200, 2500, 5000], jetpack: [200, 600, 1500], laser: [300, 500, 900, 1600] },
    shortUpgradeCosts: [200, 900],                // tracks with 2 levels
    obsidianDrillLevel: 3,

    items: {
        kit: { price: 60, max: 3, repair: 40 },
        charge: { price: 40, max: 5, fuseMs: 2000 },
        ladder: { price: 30, max: 5, length: 10 },   // cells
        plateau: { price: 30, max: 5, length: 10 },
        teleporter: { price: 90, max: 3, range: 10 }   // a pair, its ends no further apart than that
    },
    startLadders: 2,            // walls can't be climbed at first
    repairPrice: 1,             // per hull point, at the base
    rescueFee: 25,              // plus 1 per row of depth
    wreckedHull: 25,
    lives: 3,
    permadeath: false,          // production switch: losing the last life then wipes the save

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
        iceGrip: 0.12,          // and on ice, where nothing slows the robot down by itself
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

    // The first visit to a zone pays its bonus.
    zones: [
        { name: "Topsoil", fromRow: 1, bonus: 0 },
        { name: "Clay beds", fromRow: 41, bonus: 100 },
        { name: "Sandstone", fromRow: 91, bonus: 300 },
        { name: "Basalt", fromRow: 171, bonus: 800 },
        { name: "Drowned Galleries", fromRow: 256, bonus: 1500, note: "Water everywhere. Mind your cargo." },
        { name: "Frozen Deep", fromRow: 320, bonus: 2000, note: "Ice underfoot, and long drops." },
        { name: "Oil Fields", fromRow: 384, bonus: 2600, note: "Petroleum and hot rock. Do not mix." },
        { name: "Shattered Depths", fromRow: 448, bonus: 3200, note: "Everything here is cracked." },
        { name: "The Dark", fromRow: 512, bonus: 4000, note: "Your lamp barely reaches. The riches are here." }
    ],

    // The mines under the basalt, top to bottom, each from its row to the next one's. Every cave,
    // pocket and patch count is for that mine alone. `lamp` scales the sight of the robot there, and
    // `rooms` are the scripted layouts it gets.
    mines: [
        {
            rock: "marble", beds: ["schist", "chalk"], fromRow: 255, caves: 16, caveSize: [30, 90], flooded: 0.7, water: 12, sand: 8,
            fractures: 12, rubble: 8, rooms: ["sunkenHall", "sandTreasury", "cistern", "boiler", "geode"]
        },
        {
            rock: "permafrost", beds: ["shale", "conglomerate"], fromRow: 319, caves: 10, caveSize: [20, 60], shafts: 16, iceFloors: true, ice: 45, water: 5,
            fractures: 20, rooms: ["iceRink", "iceBridge", "geode", "chimney"]
        },
        {
            rock: "tarstone", beds: ["shale", "sandrock"], fromRow: 383, caves: 10, caveSize: [20, 70], hot: 16, gas: 22, oil: 34,
            fractures: 12, rooms: ["tarPit", "tarFurnace", "derrick", "furnace", "gasLarder"]
        },
        {
            rock: "gneiss", beds: ["schist", "quartzite"], fromRow: 447, caves: 12, caveSize: [20, 70], fractures: 120, rubble: 30, boulders: 45,
            crumbly: 16, rooms: ["crackedSpan", "rubbleGallery", "boulderShelf", "boulderRun", "lockbox"]
        },
        {
            rock: "darkstone", beds: ["quartzite", "conglomerate"], fromRow: 511, caves: 14, caveSize: [20, 80], lamp: 0.5, hot: 10, gas: 10, sand: 8,
            fractures: 25, boulders: 15, rooms: ["lockbox", "geode", "firingRange", "clayTrap", "furnace"]
        }
    ],

    // Lift stations: platforms under the base's columns, on the floor of these rows. Once reached, one
    // recharges, and takes the robot up to the base and back.
    liftPointerRows: 12,        // an arrow points to a station this many rows above or below
    lifts: [175, 260, 324, 388, 452, 516],

    // Ids in world.rock are the position here plus one. Only the layers have rows.
    // Soft rocks are the ones a gas explosion breaks.
    rocks: [
        { key: "soil", drawings: 8, name: "Soil", hits: 1, soft: true, fromRow: 1, toRow: 80, color: 0x8b5a2b },
        { key: "sandstone", drawings: 8, name: "Sandstone", hits: 4, fromRow: 81, toRow: 170, color: 0xc2833e },
        { key: "basalt", drawings: 8, name: "Basalt", hits: 11, fromRow: 171, toRow: 254, color: 0x49506a },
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
        { key: "chalk", drawings: 8, name: "Chalk", hits: 2, soft: true, color: 0xd8d3c2 }
    ],

    // What the robot takes home. Minerals come in veins and are the daily bread; gems are rare finds.
    // Saves hold the positions in this list: add at the end.
    gems: [
        { key: "quartz", name: "Quartz", value: 10, count: 100, fromRow: 1, toRow: 120, color: 0xf1f5f9 },
        { key: "amethyst", name: "Amethyst", value: 25, count: 90, fromRow: 30, toRow: 170, color: 0xb266ff },
        { key: "emerald", name: "Emerald", value: 55, count: 70, fromRow: 80, toRow: 220, color: 0x2ecc71 },
        { key: "ruby", name: "Ruby", value: 110, count: 64, fromRow: 140, toRow: 254, color: 0xff3b4e },
        { key: "diamond", name: "Diamond", value: 230, count: 52, fromRow: 200, toRow: 254, color: 0x6ff3ff },
        { key: "coal", name: "Coal", mineral: true, value: 4, count: 600, fromRow: 1, toRow: 100, color: 0x26262b },
        { key: "copper", name: "Copper", mineral: true, value: 7, count: 520, fromRow: 16, toRow: 140, color: 0xd9773f },
        { key: "iron", name: "Iron", mineral: true, value: 13, count: 480, fromRow: 70, toRow: 200, color: 0xa8482f },
        { key: "silver", name: "Silver", mineral: true, value: 25, count: 320, fromRow: 120, toRow: 254, color: 0xc9d3dc },
        { key: "gold", name: "Gold", mineral: true, value: 48, count: 180, fromRow: 180, toRow: 254, color: 0xffc933 },
        // Only in the deep mines.
        { key: "platinum", name: "Platinum", mineral: true, value: 80, count: 800, fromRow: 256, toRow: 574, color: 0xbfe8df },
        { key: "opal", name: "Opal", value: 330, count: 90, fromRow: 256, toRow: 446, color: 0xff8ad1 },
        { key: "starstone", name: "Starstone", value: 650, count: 90, fromRow: 390, toRow: 574, color: 0xffe066 }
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
            { rock: "clay", count: 150, rows: [2, 130], halfWidth: [2, 5], halfHeight: [0, 1] },
            { rock: "packed", count: 56, rows: [4, 90], halfWidth: [1, 4], halfHeight: [0, 2] },
            { rock: "limestone", count: 52, rows: [56, 180], halfWidth: [3, 7], halfHeight: [0, 2] },
            { rock: "slate", count: 60, rows: [120, 254], halfWidth: [3, 8], halfHeight: [0, 1] }
        ],
        looseRows: [20, 80],
        loosePatches: 56,
        crumblyRows: [12, 90],
        crumblyPatches: 36,
        slumps: 70,                 // pockets of clay that pours like sand, inside clay lenses
        slumpSize: [3, 9],
        fractures: 200,             // patches of fractured rock, more of them the deeper you go
        fractureSize: [3, 10],
        fractureFromRow: 16,
        boulders: 80,               // set in the walls and ceilings of caves
        boulderFromRow: 36,
        graniteBoulders: 140,        // more of them the deeper you go
        graniteSize: [3, 12],
        graniteFromRow: 40,
        gemCluster: [1, 2],
        veinCluster: [3, 8],
        caveGemBias: 2,             // gems are this many times likelier next to cave air
        screensPerFind: 10,         // at most one curio, and one person, for this many screens of map
        pockets: 60,                // closed sand and water pockets, about half each
        pocketSize: [4, 15],
        oilPockets: 36,             // petroleum: it goes up when it meets hot rock
        oilFromRow: 100,
        sandFromRow: 20,
        waterFromRow: 30,
        baseClearance: 5,           // no hazard or pocket this close to the base
        chambers: [60, 80],
        chamberSize: [20, 150],
        shafts: [12, 16],
        firstCaveRows: [8, 14],
        deepDropFromRow: 92,        // above it, no open drop is deeper than the starting safe fall
        iceRows: [50, 180],
        gasFromRow: 92,
        gasSeams: 50,
        hotFromRow: 190,
        hotPatches: 40,
        vaults: [8, 12],
        vaultRows: [200, 250],
        vaultGems: [3, 5]
    },

    // Scripted rooms (layouts.js) are laid band by band, ahead of the robot, in rock not yet seen.
    places: {
        cellsPerPlace: 600,     // the density aimed for
        bandRows: 16,
        fromRow: 20,            // none above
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
