// Every number of the plan lives here.
export const config = {
    columns: 64,
    rows: 128,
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
        motors: [160, 144, 128, 112, 96, 80],     // ms per cell
        drill: [180, 158, 136, 114, 92, 70],      // ms per hit
        cargo: [12, 18, 24, 30, 38, 46],          // slots for minerals and gems
        hull: [100, 120, 140, 160, 180, 200],     // hull points
        shocks: [6, 7, 8, 9, 10, 11],             // safe fall, in cells
        jump: [2.3, 3.3, 4.3],                    // cells, with D held; a tap goes about a third as high
        claws: [0, 1000, 1700, 2500, 3500, 5000], // ms of grip on walls, recharged by landing; 0: none
        jetpack: [0, 700, 1400],                  // ms of thrust, recharged by landing
        lamp: [[4, 8], [5, 10], [6, 12]],         // sight through rock, and along open air
        shield: [8, 4, 0]                         // hull lost per second touching hot rock
    },
    upgradeCosts: [40, 120, 300, 700, 1500],      // tracks with 5 levels
    ownUpgradeCosts: { claws: [200, 350, 600, 1000, 1600] },
    shortUpgradeCosts: [200, 900],                // tracks with 2 levels
    obsidianDrillLevel: 3,

    items: {
        kit: { price: 60, max: 3, repair: 40 },
        charge: { price: 40, max: 5, fuseMs: 2000 },
        ladder: { price: 30, max: 5, length: 10 },   // cells
        plateau: { price: 30, max: 5, length: 10 }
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
        accelMs: 80,            // to full speed, or to a stop
        airControl: 0.7,        // share of that acceleration left in the air,
        iceGrip: 0.12,          // and on ice, where nothing slows the robot down by itself
        climbSpeed: 4,          // up and down a ladder
        wallSpeed: 3,           // and a gripped wall
        jetSpeed: 6,            // upwards, once the jetpack has got it going
        jetAccel: 60,
        cutJump: 3,             // times the gravity once D is let go on the way up
        coyoteMs: 90,           // a jump still works this long after leaving an edge,
        bufferMs: 130,          // or when pressed this long before landing
        nudge: 10,              // speed at which it is guided round a corner
        reach: 0.05,            // a wall this close is touched,
        gripReach: 0.3,         // and one this close can be gripped
        splash: 0.3             // share of a fall's speed kept on entering water
    },
    fallDamage: { first: 20, perCell: 15 },
    blastDamage: { gas: 35, charge: 40 },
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
        { name: "Clay beds", fromRow: 21, bonus: 100 },
        { name: "Sandstone", fromRow: 46, bonus: 300 },
        { name: "Basalt", fromRow: 86, bonus: 800 }
    ],

    // Ids in world.rock are the position here plus one. Only the layers have rows.
    // Soft rocks are the ones a gas explosion breaks.
    rocks: [
        { key: "soil", name: "Soil", hits: 1, soft: true, fromRow: 1, toRow: 40, color: 0x8b5a2b },
        { key: "sandstone", name: "Sandstone", hits: 4, fromRow: 41, toRow: 85, color: 0xc2833e },
        { key: "basalt", name: "Basalt", hits: 11, fromRow: 86, toRow: 126, color: 0x49506a },
        { key: "clay", name: "Clay", hits: 2, soft: true, color: 0x8c5c38 },
        { key: "granite", name: "Granite", hits: 7, color: 0x8a8a90 },
        { key: "rubble", name: "Rubble", hits: 1, soft: true, color: 0x8f8072 },
        { key: "ice", name: "Ice", hits: 2, soft: true, color: 0xbfe6f5 },
        { key: "gas", name: "Gas shale", hits: 3, color: 0x4a5236 },
        { key: "hot", name: "Hot rock", hits: 6, color: 0x4a1f17 },
        { key: "obsidian", name: "Obsidian", hits: 15, color: 0x2e1d42 },
        { key: "loose", name: "Loose earth", hits: 1, soft: true, color: 0x80552f },
        { key: "packed", name: "Packed earth", hits: 3, soft: true, color: 0x7d5230 },
        { key: "limestone", name: "Limestone", hits: 3, color: 0xb9ab8c },
        { key: "slate", name: "Slate", hits: 6, color: 0x46505c },
        { key: "crumbly", name: "Cracked earth", hits: 3, soft: true, color: 0x7d5230 },
        { key: "boulder", name: "Boulder", hits: 5, color: 0x77716a }
    ],

    // What the robot takes home. Minerals come in veins and are the daily bread; gems are rare finds.
    // Saves hold the positions in this list: add at the end.
    gems: [
        { key: "quartz", name: "Quartz", value: 10, count: 50, fromRow: 1, toRow: 60, color: 0xf1f5f9 },
        { key: "amethyst", name: "Amethyst", value: 25, count: 45, fromRow: 15, toRow: 85, color: 0xb266ff },
        { key: "emerald", name: "Emerald", value: 55, count: 35, fromRow: 40, toRow: 110, color: 0x2ecc71 },
        { key: "ruby", name: "Ruby", value: 110, count: 32, fromRow: 70, toRow: 126, color: 0xff3b4e },
        { key: "diamond", name: "Diamond", value: 230, count: 26, fromRow: 100, toRow: 126, color: 0x6ff3ff },
        { key: "coal", name: "Coal", mineral: true, value: 4, count: 300, fromRow: 1, toRow: 50, color: 0x26262b },
        { key: "copper", name: "Copper", mineral: true, value: 7, count: 260, fromRow: 8, toRow: 70, color: 0xd9773f },
        { key: "iron", name: "Iron", mineral: true, value: 13, count: 240, fromRow: 35, toRow: 100, color: 0xa8482f },
        { key: "silver", name: "Silver", mineral: true, value: 25, count: 160, fromRow: 60, toRow: 126, color: 0xc9d3dc },
        { key: "gold", name: "Gold", mineral: true, value: 48, count: 90, fromRow: 90, toRow: 126, color: 0xffc933 }
    ],

    generation: {
        borderWave: 3,              // layer borders wander up to this many rows up or down
        // Flat patches of another rock, laid in this order.
        lenses: [
            { rock: "clay", count: 55, rows: [2, 65], halfWidth: [2, 5], halfHeight: [0, 1] },
            { rock: "packed", count: 28, rows: [4, 45], halfWidth: [1, 4], halfHeight: [0, 2] },
            { rock: "limestone", count: 26, rows: [28, 90], halfWidth: [3, 7], halfHeight: [0, 2] },
            { rock: "slate", count: 30, rows: [60, 126], halfWidth: [3, 8], halfHeight: [0, 1] }
        ],
        looseRows: [10, 40],
        loosePatches: 28,
        crumblyRows: [6, 45],
        crumblyPatches: 18,
        slumps: 35,                 // pockets of clay that pours like sand, inside clay lenses
        slumpSize: [3, 9],
        fractures: 100,             // patches of fractured rock, more of them the deeper you go
        fractureSize: [3, 10],
        fractureFromRow: 8,
        boulders: 40,               // set in the walls and ceilings of caves
        boulderFromRow: 18,
        graniteBoulders: 70,        // more of them the deeper you go
        graniteSize: [3, 12],
        graniteFromRow: 20,
        gemCluster: [1, 2],
        veinCluster: [3, 8],
        caveGemBias: 2,             // gems are this many times likelier next to cave air
        pockets: 30,                // closed sand and water pockets, about half each
        pocketSize: [4, 15],
        sandFromRow: 10,
        waterFromRow: 15,
        baseClearance: 5,           // no hazard or pocket this close to the base
        chambers: [30, 40],
        chamberSize: [20, 150],
        shafts: [6, 8],
        firstCaveRows: [8, 14],
        deepDropFromRow: 46,        // above it, no open drop is deeper than the starting safe fall
        iceRows: [25, 90],
        gasFromRow: 46,
        gasSeams: 25,
        hotFromRow: 95,
        hotPatches: 20,
        vaults: [4, 6],
        vaultRows: [100, 122],
        vaultGems: [3, 5]
    },

    colors: {
        sky: 0x8ecae6,
        base: 0x2a9d8f,
        tunnel: 0x241b14,
        fog: 0x0b0a09,
        floor: 0x0d0d10,
        sand: 0xe0c27a,
        water: 0x2f7fd0,
        robot: 0xf4d35e,
        drill: 0xd9d9d9,
        outline: 0x222222,
        hud: 0x111111
    }
};
