// Every number of the plan lives here.
export const config = {
    columns: 64,
    rows: 128,
    cellSize: 48,
    viewWidth: 800,
    viewHeight: 600,
    hudHeight: 32,

    maxHitsFactor: 3,
    flashMs: 600,

    // The base is a few cells of the surface row, in the middle of the map.
    baseFirstColumn: 31,
    baseLastColumn: 33,

    // Values per upgrade level, 0 (start) to 5.
    upgrades: {
        motors: [160, 144, 128, 112, 96, 80],   // ms per cell
        drill: [180, 158, 136, 114, 92, 70],    // ms per hit
        cargo: [8, 12, 16, 20, 25, 30]          // gem slots
    },
    upgradeCosts: [40, 120, 300, 700, 1500],    // price of levels 1 to 5, same for every track

    sightRadius: 4,

    // Ids in world.rock are the position here plus one. Rows are given for the layers only;
    // clay and granite are patches inside them.
    rocks: [
        { key: "soil", name: "Soil", hardness: 1, fromRow: 1, toRow: 40, color: 0x8b5a2b },
        { key: "sandstone", name: "Sandstone", hardness: 4, fromRow: 41, toRow: 85, color: 0xc2833e },
        { key: "basalt", name: "Basalt", hardness: 11, fromRow: 86, toRow: 126, color: 0x49506a },
        { key: "clay", name: "Clay", hardness: 2, color: 0x9c6650 },
        { key: "granite", name: "Granite", hardness: 7, color: 0x8a8a90 }
    ],

    gems: [
        { key: "quartz", name: "Quartz", value: 5, count: 110, fromRow: 1, toRow: 60, color: 0xf1f5f9 },
        { key: "amethyst", name: "Amethyst", value: 12, count: 90, fromRow: 15, toRow: 85, color: 0xb266ff },
        { key: "emerald", name: "Emerald", value: 30, count: 65, fromRow: 40, toRow: 110, color: 0x2ecc71 },
        { key: "ruby", name: "Ruby", value: 75, count: 40, fromRow: 70, toRow: 126, color: 0xff3b4e },
        { key: "diamond", name: "Diamond", value: 180, count: 20, fromRow: 100, toRow: 126, color: 0x6ff3ff }
    ],

    generation: {
        borderWave: 3,          // layer borders wander up to this many rows up or down
        clayLenses: 45,
        clayRows: [2, 65],
        graniteBoulders: 70,    // more of them the deeper you go
        graniteSize: [3, 12],
        graniteFromRow: 20,
        gemCluster: [1, 4],
        pockets: 25,            // sand and water together, about half each
        pocketSize: [4, 15],
        sandFromRow: 10,
        waterFromRow: 15,
        baseClearance: 5        // no pocket cell this close to the base
    },

    fluidStepMs: 125,
    waterDropReach: 6,          // water only flows sideways towards a drop this close
    waterSlowdown: 2,
    washMs: 3000,               // time in water that costs one gem

    saveEveryMs: 30000,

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
