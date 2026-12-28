// Every number of the plan lives here.
export const config = {
    columns: 64,
    rows: 128,
    cellSize: 48,
    viewWidth: 800,
    viewHeight: 600,
    hudHeight: 32,
    flashMs: 600,

    // The base is a few cells of the surface row, in the middle of the map. It is a solid platform.
    baseFirstColumn: 31,
    baseLastColumn: 33,

    // Values per upgrade level, starting at level 0.
    upgrades: {
        motors: [160, 144, 128, 112, 96, 80],     // ms per cell
        drill: [180, 158, 136, 114, 92, 70],      // ms per hit
        cargo: [8, 12, 16, 20, 25, 30],           // gem slots
        hull: [100, 120, 140, 160, 180, 200],     // hull points
        shocks: [6, 7, 8, 9, 10, 11],             // safe fall, in cells
        jump: [2.3, 3.3, 4.3],                    // cells, with Up held; a tap goes about a third as high
        lamp: [[4, 8], [5, 10], [6, 12]],         // sight through rock, and along open air
        shield: [8, 4, 0]                         // hull lost per second touching hot rock
    },
    upgradeCosts: [40, 120, 300, 700, 1500],      // tracks with 5 levels
    shortUpgradeCosts: [200, 900],                // tracks with 2 levels
    obsidianDrillLevel: 3,

    items: {
        kit: { price: 60, max: 3, repair: 40 },
        charge: { price: 40, max: 5, fuseMs: 2000 }
    },
    repairPrice: 1,             // per hull point, at the base
    rescueFee: 25,              // plus 1 per row of depth
    wreckedHull: 25,
    lives: 3,
    permadeath: false,          // production switch: losing the last life then wipes the save

    // The robot moves freely, off the grid. Lengths are in cells and speeds in cells per second.
    body: { half: 0.37, head: 0.4, feet: 0.5 },   // from its centre to its sides, top and bottom
    physics: {
        gravity: 40,
        maxFall: 17,
        accelMs: 80,            // to full speed, or to a stop
        airControl: 0.7,        // share of that acceleration left in the air,
        iceGrip: 0.12,          // and on ice, where nothing slows the robot down by itself
        climbSpeed: 4,          // up and down a gripped wall
        cutJump: 3,             // times the gravity once Up is let go on the way up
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

    fluidStepMs: 125,
    waterDropReach: 6,          // water only flows sideways towards a drop this close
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
        { key: "clay", name: "Clay", hits: 2, soft: true, color: 0x9c6650 },
        { key: "granite", name: "Granite", hits: 7, color: 0x8a8a90 },
        { key: "rubble", name: "Rubble", hits: 1, soft: true, color: 0x8f8072 },
        { key: "ice", name: "Ice", hits: 2, soft: true, color: 0xbfe6f5 },
        { key: "gas", name: "Gas shale", hits: 3, color: 0x4a5236 },
        { key: "hot", name: "Hot rock", hits: 6, color: 0x4a1f17 },
        { key: "obsidian", name: "Obsidian", hits: 15, color: 0x2e1d42 }
    ],

    gems: [
        { key: "quartz", name: "Quartz", value: 5, count: 220, fromRow: 1, toRow: 60, color: 0xf1f5f9 },
        { key: "amethyst", name: "Amethyst", value: 12, count: 190, fromRow: 15, toRow: 85, color: 0xb266ff },
        { key: "emerald", name: "Emerald", value: 30, count: 140, fromRow: 40, toRow: 110, color: 0x2ecc71 },
        { key: "ruby", name: "Ruby", value: 75, count: 90, fromRow: 70, toRow: 126, color: 0xff3b4e },
        { key: "diamond", name: "Diamond", value: 180, count: 45, fromRow: 100, toRow: 126, color: 0x6ff3ff }
    ],

    generation: {
        borderWave: 3,              // layer borders wander up to this many rows up or down
        clayLenses: 45,
        clayRows: [2, 65],
        graniteBoulders: 70,        // more of them the deeper you go
        graniteSize: [3, 12],
        graniteFromRow: 20,
        gemCluster: [1, 4],
        caveGemBias: 2,             // gems are this many times likelier next to cave air
        pockets: 25,                // closed sand and water pockets, about half each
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
