import { test } from "node:test";
import assert from "node:assert/strict";
import { blowApart, flightMs, fracture, poseAt } from "../digger/shards.js";
import { createRng } from "../digger/rng.js";

test("a block is cut into 6 to 10 polygons that fill it", () => {
    const random = createRng(1);
    const counts = new Set();
    for (let i = 0; i < 300; i++) {
        const shards = fracture(random);
        counts.add(shards.length);
        assert.ok(shards.every(shard => shard.corners.length >= 3 && shard.area > 0 && shard.inertia > 0));
        assert.ok(Math.abs(shards.reduce((sum, shard) => sum + shard.area, 0) - 1) < 1e-9);
    }
    assert.deepEqual([...counts].sort((a, b) => a - b), [6, 7, 8, 9, 10]);
});

test("whichever neighbours are there, no shard ends up inside one", () => {
    const random = createRng(2);
    for (let mask = 0; mask < 256; mask++) {
        const solid = (column, row) => {
            if (Math.abs(column - 5) > 1 || Math.abs(row - 5) > 1) return true;
            const place = (row - 4) * 3 + column - 4;
            return place !== 4 && (mask >> (place > 4 ? place - 1 : place) & 1) === 1;
        };
        const flight = blowApart(5, 5, solid, random);
        for (let n = 0; n < flight.shards.length; n++) {
            for (let frame = 0; frame <= 60; frame++) {   // between two, a corner can be grazed
                const { x, y } = poseAt(flight, n, frame * flightMs / 60);
                assert.ok(!solid(Math.floor(x), Math.floor(y)), `mask ${mask}: ${x}, ${y}`);
            }
        }
    }
});

test("shards fall where there is room, and stay on a floor", () => {
    const random = createRng(3);
    for (let i = 0; i < 20; i++) {
        const falling = blowApart(5, 5, () => false, random);
        falling.shards.forEach((_, n) => assert.ok(poseAt(falling, n, flightMs).y > 7));
        const resting = blowApart(5, 5, (column, row) => row >= 6, random);
        resting.shards.forEach((_, n) => {
            const { y } = poseAt(resting, n, flightMs);
            assert.ok(y < 6 && y > 4, `${y}`);
        });
    }
});
