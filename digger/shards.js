// How a broken block flies to pieces. It is cut into convex polygons that bounce off the cells around.
// Their whole flight is worked out as the block breaks, and the renderer only plays it back.
// Lengths are in cells and times in seconds. No PixiJS here.

const patternCount = 16;      // ways of cutting a block, made once and reused
const fewest = 6;             // shards in a block
const most = 10;

const frameRate = 60;         // positions kept per second,
const substeps = 2;           // and steps worked out for each
export const flightMs = 1000;
const frames = Math.round(flightMs / 1000 * frameRate);

const gravity = 24;
const burstSpeed = 5;         // away from the middle of the block, for a shard at its edge
const openSpeed = 2.5;        // towards the neighbours that are open
const hop = 2;                // upwards
const spin = 9;               // radians per second, at most
const bounce = 0.45;          // share of the speed kept
const friction = 0.35;
const restSpeed = 0.7;        // slower than this, it no longer bounces
const skin = 1e-4;            // left between a shard and what it touches
const inset = 0.92;           // shards collide as if slightly smaller, so that they start out free

const between = (random, low, high) => low + random() * (high - low);

// The part of a convex polygon that is nearer to `a` than to `b`.
function clip(polygon, a, b) {
    const nx = b[0] - a[0];
    const ny = b[1] - a[1];
    const limit = (b[0] ** 2 + b[1] ** 2 - a[0] ** 2 - a[1] ** 2) / 2;
    const side = ([x, y]) => x * nx + y * ny - limit;
    const kept = [];
    polygon.forEach((from, n) => {
        const to = polygon[(n + 1) % polygon.length];
        const start = side(from);
        const end = side(to);
        if (start <= 0) kept.push(from);
        if (start < 0 && end > 0 || start > 0 && end < 0) {
            const t = start / (start - end);
            kept.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t]);
        }
    });
    return kept;
}

// Centre, area and inertia (per unit of mass) of a polygon, with its corners taken from the centre.
function shardOf(polygon) {
    let area = 0;
    let x = 0;
    let y = 0;
    polygon.forEach(([ax, ay], n) => {
        const [bx, by] = polygon[(n + 1) % polygon.length];
        const cross = ax * by - bx * ay;
        area += cross / 2;
        x += (ax + bx) * cross / 6;
        y += (ay + by) * cross / 6;
    });
    x /= area;
    y /= area;
    const corners = polygon.map(([px, py]) => [px - x, py - y]);
    let inertia = 0;
    corners.forEach(([ax, ay], n) => {
        const [bx, by] = corners[(n + 1) % corners.length];
        inertia += (ax * by - bx * ay) * (ax * ax + ax * bx + bx * bx + ay * ay + ay * by + by * by) / 12;
    });
    return { x, y, area, corners, inertia: inertia / area };
}

// Cuts the unit square into 6 to 10 shards: each is what lies nearest to one of as many points.
export function fracture(random) {
    const count = fewest + Math.floor(random() * (most - fewest + 1));
    const points = [];
    while (points.length < count) {
        // The furthest of a few tries from the points so far, so that no shard is a mere sliver.
        let best = null;
        let bestGap = -1;
        for (let i = 0; i < 6; i++) {
            const point = [between(random, 0.05, 0.95), between(random, 0.05, 0.95)];
            const gap = Math.min(...points.map(([x, y]) => Math.hypot(x - point[0], y - point[1])), 9);
            if (gap > bestGap) [best, bestGap] = [point, gap];
        }
        points.push(best);
    }
    return points.map(point => shardOf(points.reduce(
        (polygon, other) => other === point ? polygon : clip(polygon, point, other),
        [[0, 0], [1, 0], [1, 1], [0, 1]]
    )));
}

let patterns = null;

// Breaks the block of a cell. `solid(column, row)` tells which cells are there to bounce off.
// Returns the shards and their flight, for poseAt.
export function blowApart(column, row, solid, random = Math.random) {
    patterns ??= Array.from({ length: patternCount }, () => fracture(random));
    const shards = patterns[Math.floor(random() * patternCount)];
    // They burst out on the sides where there is room.
    const open = [0, 0];
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (solid(column + dx, row + dy)) continue;
        open[0] += dx;
        open[1] += dy;
    }

    const path = new Float32Array(shards.length * (frames + 1) * 3);   // x, y, angle
    shards.forEach((shard, n) => {
        const force = between(random, 0.7, 1.3);
        const body = {
            x: column + shard.x,
            y: row + shard.y,
            angle: 0,
            vx: force * ((shard.x - 0.5) * 2 * burstSpeed + open[0] * openSpeed),
            vy: force * ((shard.y - 0.5) * 2 * burstSpeed + open[1] * openSpeed - hop),
            spin: between(random, -spin, spin)
        };
        for (let frame = 0; frame <= frames; frame++) {
            path.set([body.x, body.y, body.angle], (n * (frames + 1) + frame) * 3);
            for (let i = 0; i < substeps; i++) step(body, shard, solid, 1 / frameRate / substeps);
        }
    });
    return { shards, path };
}

function step(body, shard, solid, time) {
    body.vy += gravity * time;
    body.x += body.vx * time;
    body.y += body.vy * time;
    body.angle += body.spin * time;

    const cos = Math.cos(body.angle) * inset;
    const sin = Math.sin(body.angle) * inset;
    // The middle comes last: the corner of a cell can get in between two corners of the shard.
    for (const [cx, cy] of [...shard.corners, [0, 0]]) {
        const rx = cx * cos - cy * sin;
        const ry = cx * sin + cy * cos;
        const x = body.x + rx;
        const y = body.y + ry;
        if (solid(Math.floor(x), Math.floor(y))) collide(body, shard.inertia, rx, ry, wayOut(x, y, solid));
    }
}

// The nearest face of a solid cell, among those with room behind, from a point inside it.
function wayOut(x, y, solid) {
    const column = Math.floor(x);
    const row = Math.floor(y);
    let nearest = null;
    for (const [nx, ny, depth] of [
        [-1, 0, x - column], [1, 0, column + 1 - x], [0, -1, y - row], [0, 1, row + 1 - y]
    ]) {
        if (!solid(column + nx, row + ny) && (!nearest || depth < nearest.depth)) nearest = { nx, ny, depth };
    }
    return nearest;
}

// Pushes a corner back out, with the bounce, the rubbing and the change of spin that come with it.
// (rx, ry) goes from the centre of the shard to that corner.
function collide(body, inertia, rx, ry, face) {
    if (!face) return;
    const { nx, ny, depth } = face;
    body.x += nx * (depth + skin);
    body.y += ny * (depth + skin);

    const vx = body.vx - body.spin * ry;
    const vy = body.vy + body.spin * rx;
    const into = vx * nx + vy * ny;
    if (into >= 0) return;
    const lever = rx * ny - ry * nx;
    const push = -(1 + (into < -restSpeed ? bounce : 0)) * into / (1 + lever * lever / inertia);

    const [tx, ty] = [-ny, nx];
    const along = vx * tx + vy * ty;
    const arm = rx * ty - ry * tx;
    const grip = Math.min(Math.max(-along / (1 + arm * arm / inertia), -friction * push), friction * push);

    body.vx += push * nx + grip * tx;
    body.vy += push * ny + grip * ty;
    body.spin += (lever * push + arm * grip) / inertia;
}

// Where the shard number `n` is `ms` after the block broke, between the two frames around it.
export function poseAt({ path }, n, ms) {
    const at = Math.min(Math.max(ms / 1000 * frameRate, 0), frames);
    const frame = Math.min(Math.floor(at), frames - 1);
    const from = (n * (frames + 1) + frame) * 3;
    const [x, y, angle] = [0, 1, 2].map(i => path[from + i] + (path[from + 3 + i] - path[from + i]) * (at - frame));
    return { x, y, angle };
}
