import { askReplace, createTalk, talkKey, talking } from "../digger/folk.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { config } from "../digger/config.js";
import { EMPTY, ROCK, SAND, WATER, cellIndex, createWorld } from "../digger/world.js";
import { createRobot, fireLaser, rules, hurt, place, placeTeleporter, press, pressJump, release, releaseJump, rescue, stats, update, useKit, teleportReach } from "../digger/robot.js";
import { isRevealed, isVisible, look } from "../digger/fog.js";

// Soil everywhere, a robot at column 10, and helpers to carve cells and let time pass.
function setup(row = 0) {
    const world = createWorld(1);
    const robot = createRobot();
    robot.upgrades.claws = 5;
    place(robot, 10, row);
    const at = (column, r) => cellIndex(world, column, r);
    const carve = (column, from, to = from) => {
        for (let r = from; r <= to; r++) world.rock[at(column, r)] = EMPTY;
    };
    const run = ms => {
        for (let time = 0; time < ms; time += 16) update(robot, world, 16);
    };
    const tap = direction => {
        press(robot, direction);
        release(robot, direction);
    };
    return { world, robot, at, carve, run, tap };
}

test("damage grows with depth, tenfold at the bottom, and armour turns most of it aside", () => {
    const taken = (row, armour) => {
        const { world, robot } = setup(row);
        robot.upgrades.armour = armour;
        hurt(robot, world, 10, "rubble");   // what it takes: a full hit wrecks it, and the hull is reset
        return robot.events.find(event => event.type === "hurt").amount;
    };
    const rows = config.zones.map(zone => zone.fromRow);
    const bare = rows.map(row => taken(row, 0));
    assert.deepEqual(bare, config.zones.map(zone => Math.round(10 * zone.danger)));
    assert.ok(bare.every((points, n) => !n || points > bare[n - 1]));
    assert.equal(bare.at(-1), 10 * bare[0]);
    assert.equal(taken(rows.at(-1), 5), 18);
    assert.equal(taken(1, 5), 2);
});

test("harder worlds multiply the damage, and their last wreck ends the game", () => {
    for (const [difficulty, hull] of [["hard", 80], ["nightmare", 70]]) {
        const { world, robot } = setup(1);
        Object.assign(robot, { difficulty, lives: rules({ difficulty }).lives });
        hurt(robot, world, 10, "rubble");
        assert.equal(robot.hull, hull, difficulty);
        const { lives } = config.difficulties[difficulty];
        for (let n = 1; n <= lives; n++) {
            assert.equal(hurt(robot, world, 1000, "rubble"), true);
            assert.equal(robot.events.some(event => event.type === "gameover"), n === lives);
        }
        assert.equal(robot.lives, 0);
    }
});

test("upgrade levels set the robot's abilities", () => {
    const robot = createRobot();
    assert.deepEqual(stats(robot), {
        moveMs: 188, hitMs: 180, hitPower: 1, cargoSize: 12, maxHull: 100, armour: 1, safeFall: 6, jumpHeight: 2.3, gripTime: 0, jetTime: 0, jetUses: 0, gripUses: 0, wallJumps: 0, laserShots: 0,
        burnPerSecond: 8, near: 4, far: 8
    });
});

test("an unsupported robot falls until it lands", () => {
    const { robot, carve, run } = setup();
    carve(10, 1, 4);
    run(2000);
    assert.equal(robot.row, 4);
    assert.equal(robot.hull, 100);
});

test("falls hurt from seven cells on", () => {
    for (const [depth, lost] of [[6, 0], [7, 20], [10, 65], [12, 95]]) {
        const { robot, carve, run } = setup();
        carve(10, 1, depth);
        run(3000);
        assert.equal(robot.row, depth);
        assert.equal(robot.hull, 100 - lost, `${depth} cells`);
    }
});

test("water breaks a fall", () => {
    const { world, robot, at, carve, run } = setup();
    carve(10, 1, 12);
    world.fluid[at(10, 12)] = WATER;
    run(4000);
    assert.equal(robot.row, 12);
    assert.equal(robot.hull, 100);
});

test("holding D jumps higher than a tap, the same at any frame rate", () => {
    for (const [held, frame, low, high] of [[1000, 4, 2.25, 2.31], [1000, 33, 2.25, 2.31], [16, 16, 0.5, 1.1]]) {
        const { world, robot } = setup();
        update(robot, world, 16);
        pressJump(robot);
        let top = robot.y;
        for (let time = 0; time < 1500; time += frame) {
            if (time >= held) releaseJump(robot);
            update(robot, world, frame);
            top = Math.min(top, robot.y);
        }
        assert.ok(0.5 - top >= low && 0.5 - top <= high, `${held} ms rose ${0.5 - top}`);
        assert.equal(robot.y, 0.5);
    }
});

test("a jump and a side key reach a ledge two cells up, not three", () => {
    for (const [ledge, reached] of [[8, true], [7, false]]) {
        const { robot, carve, run } = setup(10);
        carve(10, 5, 10);
        carve(11, 5, ledge);
        run(32);
        press(robot, "right");
        pressJump(robot);
        run(350);
        release(robot, "right");
        run(1000);
        assert.deepEqual([robot.column, robot.row], reached ? [11, ledge] : [10, 10]);
    }
});

test("the robot is not tied to the cells, and runs over a gap of one", () => {
    const { robot, carve, run } = setup();
    carve(12, 1, 8);
    press(robot, "right");
    run(100);
    assert.notEqual(robot.x % 1, 0.5);
    run(700);
    assert.ok(robot.column > 12);
    assert.equal(robot.row, 0);
});

test("walking off an edge drops down", () => {
    const { robot, carve, run } = setup(5);
    carve(10, 5);
    carve(11, 5, 8);
    carve(12, 5, 8);
    press(robot, "right");
    run(350);
    release(robot, "right");
    run(1500);
    assert.equal(robot.row, 8);
});

test("Down lines the robot up with a hole it stands on the edge of", () => {
    const { robot, carve, run } = setup();
    carve(10, 1, 3);
    robot.x = 10.2;
    press(robot, "down");
    run(150);
    release(robot, "down");
    run(1000);
    assert.equal(robot.row, 3);
});

test("jumping from wall to wall climbs out of a ten deep shaft with the claws, not without", () => {
    for (const level of [5, 0]) {
        const { robot, carve, run } = setup(10);
        carve(10, 1, 10);
        robot.upgrades.claws = level;
        let highest = robot.row;
        for (let n = 0; n < 30; n++) {
            press(robot, n % 2 ? "right" : "left");
            pressJump(robot);
            for (let time = 0; time < 300; time += 16) {
                run(16);
                highest = Math.min(highest, robot.row);
            }
            releaseJump(robot);
            robot.held = [];
        }
        assert.equal(highest <= 1, level > 0, String(highest));
    }
});

test("a wall catches a short fall, not a long one", () => {
    for (const [from, row, hull] of [[4, 12, 100], [7, 12, 5]]) {
        const { robot, carve, run } = setup();
        carve(10, 1, 12);
        robot.gripMs = Infinity;
        while (robot.row < from) run(16);
        press(robot, "left");
        run(4000);
        assert.deepEqual([robot.row, robot.hull], [row, hull]);
    }
});

test("the best drill goes through the hardest rock four times as fast, counting every hit", () => {
    for (const [level, strikes] of [[0, 11], [3, 6], [4, 4], [5, 3]]) {
        const { world, robot, at, carve, run } = setup(3);
        carve(10, 3);
        world.rock[at(10, 4)] = ROCK.basalt;
        robot.upgrades.drill = level;
        press(robot, "down");
        run(strikes * config.upgrades.drill[level] - 40);
        assert.equal(world.rock[at(10, 4)], ROCK.basalt, `level ${level}`);
        run(80);
        assert.equal(world.rock[at(10, 4)], EMPTY, `level ${level}`);
        const hits = robot.events.filter(event => event.type === "hit");
        assert.deepEqual([hits.length, hits[0].blows], [strikes - 1, config.drillPower[level]]);
    }
});

test("Up drills but never jumps, D jumps but never drills", () => {
    const { world, robot, at, carve, run } = setup(3);
    carve(10, 3);
    pressJump(robot);
    run(1000);
    assert.equal(world.rock[at(10, 2)], ROCK.soil);
    releaseJump(robot);

    press(robot, "up");
    run(1000);
    assert.equal(world.rock[at(10, 2)], EMPTY);
    assert.equal(robot.y, 3.5);
    release(robot, "up");
    press(robot, "up");
    run(200);
    assert.equal(robot.y, 3.5);

    pressJump(robot);
    run(150);
    assert.equal(robot.row, 2);
});

test("Up or D leaps out of water onto a ledge", () => {
    for (const key of ["up", "jump"]) {
        const { world, robot, at, carve, run } = setup(8);
        carve(10, 3, 8);
        carve(11, 3, 5);
        for (let row = 6; row <= 8; row++) world.fluid[at(10, row)] = WATER;
        if (key === "up") press(robot, "up");
        else pressJump(robot);
        press(robot, "right");
        for (let time = 0; time < 3000 && robot.column === 10; time += 16) run(16);
        releaseJump(robot);
        robot.held = [];
        run(1000);
        assert.deepEqual([robot.column, robot.row], [11, 5], key);
    }
});

test("a step onto ice slides on a way once the key is let go", () => {
    const { world, robot, at, carve, run } = setup(3);
    for (let column = 10; column <= 18; column++) carve(column, 3);
    for (let column = 11; column <= 16; column++) world.rock[at(column, 4)] = ROCK.ice;
    press(robot, "right");
    run(320);
    release(robot, "right");
    run(3000);
    assert.deepEqual([robot.column, robot.row], [12, 3]);
});

test("obsidian needs the third drill level", () => {
    const { world, robot, at, run } = setup();
    world.rock[at(10, 1)] = ROCK.obsidian;
    press(robot, "down");
    run(5000);
    assert.equal(world.rock[at(10, 1)], ROCK.obsidian);
    assert.equal(robot.events.filter(event => event.type === "blocked").length, 1);

    robot.upgrades.drill = 3;
    run(3000);
    assert.equal(world.rock[at(10, 1)], EMPTY);
});

test("sand takes one hit", () => {
    const { world, robot, at, carve, run } = setup();
    carve(10, 1);
    world.fluid[at(10, 1)] = SAND;
    press(robot, "down");
    run(200);
    assert.equal(world.fluid[at(10, 1)], 0);
});

test("the base is a platform over a hole, until Down is pressed", () => {
    const { robot, carve, run, tap } = setup();
    place(robot, 32, 0);
    carve(32, 1, 3);
    run(1000);
    assert.equal(robot.row, 0);
    press(robot, "down");
    run(100);
    release(robot, "down");
    run(2000);
    assert.equal(robot.row, 3);
});

test("water washes away the cheapest gem", () => {
    const { world, robot, at, carve } = setup(1);
    carve(10, 1);
    world.fluid[at(10, 1)] = WATER;
    robot.cargo = [5, 1];
    update(robot, world, config.washMs);
    assert.deepEqual(robot.cargo, [5]);
});

test("hot rock burns while touched", () => {
    const { world, robot, at, carve, run } = setup(3);
    carve(10, 3);
    world.rock[at(11, 3)] = ROCK.hot;
    run(1000);
    assert.equal(robot.hull, 100);
    robot.x = 10.62;
    run(1000);
    assert.equal(robot.hull, 92);
});

test("a wreck costs a life, the cargo and a fee; a rescue keeps the hull", () => {
    const { world, robot, carve } = setup(20);
    carve(10, 20);
    Object.assign(robot, { money: 100, cargo: [1], hull: 10 });
    hurt(robot, world, 50, "rubble");
    assert.deepEqual([robot.column, robot.row], [32, 0]);
    assert.deepEqual([robot.hull, robot.lives, robot.money, robot.cargo.length], [25, 2, 55, 0]);

    Object.assign(robot, { hull: 60 });
    rescue(robot, world);
    assert.deepEqual([robot.hull, robot.lives, robot.money], [60, 2, 30]);
});

test("without permadeath the lives refill", () => {
    const { world, robot } = setup();
    robot.lives = 1;
    hurt(robot, world, 500, "gas");
    assert.equal(robot.lives, config.lives);
    assert.ok(!robot.events.some(event => event.type === "gameover"));
});

test("a repair kit restores hull, up to the maximum", () => {
    const robot = createRobot();
    Object.assign(robot, { hull: 80, items: { kit: 1, charge: 0 } });
    assert.equal(useKit(robot), true);
    assert.equal(robot.hull, 100);
    assert.equal(useKit(robot), false);
});

test("a new zone pays its bonus once", () => {
    const { fromRow, bonus } = config.zones[1];
    const { robot, carve, run, tap } = setup(fromRow - 1);
    carve(10, fromRow - 1);
    carve(10, fromRow);
    run(1000);
    assert.equal(robot.row, fromRow);
    assert.deepEqual([robot.money, robot.zones, robot.record], [bonus, 2, fromRow]);
    tap("up");
    run(1000);
    assert.equal(robot.money, bonus);
});

test("sight reaches further along open air than through rock", () => {
    const { world, carve } = setup();
    for (let column = 10; column <= 18; column++) carve(column, 20);
    look(world, 10, 20, 4, 8);
    assert.equal(isRevealed(world, 14, 20), true);
    assert.equal(isVisible(world, 18, 20), true);
    assert.equal(isVisible(world, 10, 26), false);
    look(world, 40, 60, 4, 8);
    assert.equal(isVisible(world, 18, 20), false);
    assert.equal(isRevealed(world, 18, 20), true);
});


test("the jetpack flies once D is pressed again in the air, until its thrust runs out", () => {
    const highest = level => {
        const { robot, carve, run } = setup(30);
        carve(10, 5, 30);
        robot.upgrades.jetpack = level;
        run(32);
        pressJump(robot);
        run(200);
        releaseJump(robot);
        run(32);
        pressJump(robot);
        let top = robot.y;
        for (let time = 0; time < 3000; time += 16) {
            run(16);
            top = Math.min(top, robot.y);
        }
        assert.equal(robot.row, 30);
        assert.equal(robot.jetMs, config.upgrades.jetpack[level], "landing readies the next use");
        return 30.5 - top;
    };
    const [none, first, second] = [0, 1, 3].map(highest);
    assert.ok(none < 2.4 && first > none + 2 && second > first + 3, `${none} ${first} ${second}`);
});

test("the jetpack can break a fall", () => {
    const { robot, carve, run } = setup();
    carve(10, 1, 20);
    robot.upgrades.jetpack = 2;
    robot.jetMs = 1400;
    while (robot.row < 14) run(16);
    pressJump(robot);
    run(600);
    releaseJump(robot);
    run(3000);
    assert.equal(robot.row, 20);
    assert.equal(robot.hull, 100);
});

test("a full hold swaps its cheapest mineral for better, and never loses a gem", () => {
    const id = key => config.gems.findIndex(gem => gem.key === key) + 1;
    const size = config.upgrades.cargo[0];
    const dig = (hold, find) => {
        const { world, robot, at, run } = setup();
        robot.cargo = [...hold];
        world.gem[at(10, 1)] = id(find);
        press(robot, "down");
        run(200);
        return { broke: world.rock[at(10, 1)] === EMPTY, cargo: robot.cargo, left: world.gem[at(10, 1)] };
    };
    const coal = Array(size).fill(id("coal"));
    const quartz = Array(size).fill(id("quartz"));
    for (const find of ["quartz", "gold"]) {
        const { cargo } = dig(coal, find);
        assert.equal(cargo.length, size);
        assert.ok(cargo.includes(id(find)));
    }
    assert.deepEqual(dig(coal, "coal"), { broke: true, cargo: coal, left: 0 });
    assert.deepEqual(dig(quartz, "gold"), { broke: true, cargo: quartz, left: 0 });
    assert.deepEqual(dig(quartz, "ruby"), { broke: false, cargo: quartz, left: id("ruby") });
});

test("the claws give so many wall jumps and so much sliding, both back after landing", () => {
    for (const level of [1, 2]) {
        const { robot, carve, run } = setup(12);
        carve(10, 1, 12);
        robot.upgrades.claws = level;
        let jumps = 0;
        for (let n = 0; n < 6; n++) {
            press(robot, n % 2 ? "right" : "left");
            pressJump(robot);
            run(48);
            jumps = Math.max(jumps, robot.jumpsUsed);
            releaseJump(robot);
            run(100);
            robot.held = [];
        }
        assert.equal(jumps, config.wallJumps[level]);
        run(3000);
        assert.ok(robot.gripUsed >= 1);
        assert.deepEqual([robot.jumpsUsed, robot.gripMs], [0, config.upgrades.claws[level]]);
    }
});

test("sliding down a wall is free: only jumping off it is a use, and with none left it still slides", () => {
    for (const used of [0, config.uses.claws[1]]) {
        const { robot, carve, run } = setup(2);   // in the shaft, clear of the base platform
        carve(10, 1, 12);
        robot.upgrades.claws = 1;
        robot.gripMs = config.upgrades.claws[1];
        robot.gripUsed = used;
        press(robot, "left");
        run(400);
        assert.ok(robot.sliding);
        assert.equal(robot.gripUsed, used, "sliding");
        pressJump(robot);
        run(48);
        const jumps = used ? 0 : 1;
        assert.deepEqual([robot.jumpsUsed, robot.gripUsed], [jumps, used + jumps]);
    }
});

test("the jetpack works three times, then not until the base gives the uses back", () => {
    const { robot, carve, run } = setup(20);
    carve(10, 10, 20);
    robot.upgrades.jetpack = 1;
    run(32);
    const fly = () => {
        const events = [];
        pressJump(robot);
        run(200);
        releaseJump(robot);
        run(32);
        pressJump(robot);
        const before = robot.jetMs;
        run(150);
        const used = before - robot.jetMs;
        releaseJump(robot);
        run(2000);
        events.push(...robot.events.filter(event => event.type === "spent"));
        return { used, events };
    };
    for (let n = 1; n <= 3; n++) {
        assert.ok(fly().used > 0, `use ${n}`);
        assert.equal(robot.jetUsed, n);
    }
    assert.equal(robot.jetSpent, true);
    assert.equal(fly().used, 0);
    assert.equal(robot.jetUsed, 3);

    place(robot, config.baseFirstColumn, 0);
    run(32);
    assert.deepEqual([robot.jetUsed, robot.jetSpent, robot.jetMs], [0, false, config.upgrades.jetpack[1]]);
});

test("two taps in one flight are one use, and the last level never runs out", () => {
    const { robot, carve, run } = setup(20);
    carve(10, 1, 20);
    robot.upgrades.jetpack = 3;
    run(32);
    pressJump(robot);
    run(200);
    for (let n = 0; n < 2; n++) {
        releaseJump(robot);
        run(32);
        pressJump(robot);
        run(100);
    }
    assert.equal(robot.jetUsed, 1);
    assert.equal(stats(robot).jetUses, Infinity);
});

test("the laser cuts out the nearest ore it can see, and only so many times", () => {
    const { world, robot, carve, run, at } = setup(20);
    carve(10, 20, 20);
    for (let x = 11; x <= 14; x++) world.rock[at(x, 20)] = EMPTY;
    const quartz = config.gems.findIndex(gem => gem.key === "quartz") + 1;
    world.gem[at(15, 20)] = quartz;       // at the end of the gallery
    world.gem[at(10, 24)] = quartz;       // behind rock
    world.revealed.fill(1);
    robot.upgrades.laser = 1;
    run(32);
    assert.equal(fireLaser(robot, world), true);
    assert.equal(world.rock[at(15, 20)], EMPTY);
    assert.deepEqual(robot.cargo, [quartz]);
    run(1000);
    assert.equal(fireLaser(robot, world), false, "nothing else in sight");
    assert.equal(robot.laserUsed, 1);
    for (let y = 21; y <= 23; y++) world.rock[at(10, y)] = EMPTY;
    robot.laserUsed = config.upgrades.laser[1];
    assert.equal(fireLaser(robot, world), false, "out of shots");
    robot.laserUsed = 0;
    assert.equal(fireLaser(robot, world), true);
});

test("teleporter ends can be any distance apart, and carry the robot over", () => {
    const { world, robot, carve, run } = setup(20);
    for (const [column, row] of [[10, 20], [49, 300], [50, 300]]) carve(column, row);
    robot.items.teleporter = 1;
    run(32);
    assert.equal(placeTeleporter(robot, world), true);
    place(robot, 50, 300);
    run(32);
    assert.equal(placeTeleporter(robot, world), true, "280 rows down, 40 columns across");
    assert.equal(robot.items.teleporter, 0);
    run(100);
    assert.equal(robot.column, 50, "not from under the one laying it");
    place(robot, 49, 300);
    run(32);
    press(robot, "right");
    for (let n = 0; n < 40 && robot.column !== 10; n++) run(16);
    assert.deepEqual([robot.column, robot.row], [10, 20]);
});

test("a row holds one teleporter: a new end does away with any other pair there, with no refund", () => {
    const { world, robot, at } = setup(20);
    const old = { a: at(3, 27), b: at(5, 27) };
    world.portals.push({ a: at(3, 20), b: at(5, 25) }, { ...old });
    const lay = (column, row) => {
        place(robot, column, row);
        return placeTeleporter(robot, world, true);   // having said yes
    };
    assert.equal(lay(10, 20), false, "none to lay");
    assert.equal(world.portals.length, 2);
    robot.items.teleporter = 1;
    assert.equal(lay(10, 20), true);
    assert.deepEqual(world.portals, [old, { a: at(10, 20), b: null }]);
    assert.equal(lay(14, 20), true, "its own other end, on the same row");
    assert.deepEqual(world.portals, [old, { a: at(10, 20), b: at(14, 20) }]);
    robot.items.teleporter = 1;
    assert.equal(lay(10, 27), true);
    assert.deepEqual(world.portals, [{ a: at(10, 20), b: at(14, 20) }, { a: at(10, 27), b: null }]);
    assert.equal(lay(12, 20), true, "a second end replaces too");
    assert.deepEqual(world.portals, [{ a: at(10, 27), b: at(12, 20) }]);
    assert.equal(robot.items.teleporter, 0);
    assert.equal(robot.events.filter(event => event.type === "replaced").length, 3);
});

test("a teleporter end holds the robot over a hole, and Down goes through", () => {
    const { world, robot, at, carve, run } = setup();
    carve(14, 1, 4);
    world.portals.push({ a: at(10, 0), b: at(14, 0) });
    press(robot, "right");
    release(robot, "right");
    place(robot, 14, 0);
    robot.onPad = at(14, 0);
    run(1000);
    assert.deepEqual([robot.column, robot.row], [14, 0]);
    press(robot, "down");
    run(100);
    release(robot, "down");
    run(1000);
    assert.equal(robot.row, 4);
});

test("while a teleporter waits for its other end, the robot knows what laying it here would do", () => {
    const world = createWorld(1);
    const robot = createRobot();
    Object.assign(robot, { column: 10, row: 40 });
    assert.equal(teleportReach(robot, world), null);
    world.portals.push({ a: cellIndex(world, 30, 35), b: null });
    assert.deepEqual(teleportReach(robot, world), { rows: 5, replaces: false, onEnd: false });
    world.portals.unshift({ a: cellIndex(world, 2, 40), b: cellIndex(world, 3, 60) });
    assert.equal(teleportReach(robot, world).replaces, true);
});

test("doing away with a teleporter asks first: only Y does it", () => {
    const world = createWorld(1);
    const robot = createRobot();
    const at = (column, row) => cellIndex(world, column, row);
    const old = { a: at(3, 20), b: at(5, 25) };
    world.portals.push({ ...old });
    robot.items.teleporter = 1;
    Object.assign(robot, { column: 10, row: 20 });
    for (const key of ["n", "N", "Enter", " ", "Escape"]) {
        assert.equal(placeTeleporter(robot, world), false);
        assert.equal(robot.events.pop().type, "confirmReplace");
        const talk = createTalk();
        askReplace(talk);
        assert.equal(talkKey(talk, robot, world, "d"), false, "other keys wait");
        assert.equal(talkKey(talk, robot, world, key), true);
        assert.ok(!talking(talk));
        assert.deepEqual(world.portals, [old], key);
        assert.equal(robot.items.teleporter, 1);
    }
    const talk = createTalk();
    askReplace(talk);
    assert.equal(talkKey(talk, robot, world, "y"), true);
    assert.deepEqual(world.portals, [{ a: at(10, 20), b: null }]);
    assert.equal(robot.items.teleporter, 0);
});
