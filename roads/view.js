// The road ahead as seen from a little behind and above the car, everything flat on the ground.
import { moved, offset } from "./network.js";

export const branchColours = ["#f97316", "#a855f7", "#14b8a6", "#ec4899"];
const usualLanes = { motorway: 2, trunk: 2, link: 1 };
const laneWidth = 3.5;
const back = 60;        // metres the eye is behind the car
const up = 28;          // and above the road
const closest = 5;      // nothing nearer than this is drawn
const furthest = 1200;

// The ways and rivers with the box each one fits in, so that only those nearby are drawn.
export function scenery(data) {
    const boxed = (thing, places) => {
        const lons = places.map(([lon]) => lon);
        const lats = places.map(([, lat]) => lat);
        return { thing, places, low: [Math.min(...lons), Math.min(...lats)], high: [Math.max(...lons), Math.max(...lats)] };
    };
    return {
        ways: data.ways.map(way => boxed(way, way.n.map(i => data.points[i]))),
        rivers: data.rivers.map(river => boxed(river, river))
    };
}

// Those of `list` that come within `metres` of a place.
export function around(list, place, metres) {
    const [lon, lat] = place;
    const east = metres / (111_320 * Math.cos(lat * Math.PI / 180));
    const north = metres / 111_320;
    return list.filter(({ low, high }) =>
        low[0] < lon + east && high[0] > lon - east && low[1] < lat + north && high[1] > lat - north);
}

export function drawView(ctx, land, width, height, car, branches = []) {
    const horizon = height * 0.2;
    // Never so long that the car, `back` metres ahead of the eye, drops off the bottom.
    const focal = Math.min(height * 1.3, width * 0.8);
    const cos = Math.cos(car.heading);
    const sin = Math.sin(car.heading);
    const eye = moved(car.point, -back * sin, -back * cos);
    // A place as [metres to the right, metres ahead] of the eye.
    const local = place => {
        const [east, north] = offset(eye, place);
        return [east * cos - north * sin, east * sin + north * cos];
    };
    const screen = ([x, z]) => [width / 2 + focal * x / z, horizon + focal * up / z];

    // A shape on the ground, cut off where it comes closer than can be drawn.
    const fill = (corners, colour) => {
        const kept = [];
        corners.forEach((a, i) => {
            const b = corners[(i + 1) % corners.length];
            if (a[1] >= closest) kept.push(a);
            if ((a[1] >= closest) !== (b[1] >= closest)) {
                kept.push([a[0] + (b[0] - a[0]) * (closest - a[1]) / (b[1] - a[1]), closest]);
            }
        });
        if (kept.length < 3) return;
        ctx.fillStyle = colour;
        ctx.beginPath();
        for (const corner of kept) ctx.lineTo(...screen(corner));
        ctx.fill();
    };
    // A band from a to b, `across` metres wide, `side` metres to the right of the middle.
    const band = (a, b, across, colour, side = 0) => {
        const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (!long || (a[1] < closest && b[1] < closest)) return;
        const [rx, rz] = [(b[1] - a[1]) / long, -(b[0] - a[0]) / long];
        const [left, right] = [side - across / 2, side + across / 2];
        fill([[a[0] + rx * left, a[1] + rz * left], [b[0] + rx * left, b[1] + rz * left],
            [b[0] + rx * right, b[1] + rz * right], [a[0] + rx * right, a[1] + rz * right]], colour);
    };
    const disc = ([x, z], radius, colour) => fill(
        Array.from({ length: 8 }, (_, i) => [x + radius * Math.cos(i * Math.PI / 4), z + radius * Math.sin(i * Math.PI / 4)]),
        colour);
    const line = (points, across, colour, side = 0) => {
        for (let i = 1; i < points.length; i++) band(points[i - 1], points[i], across, colour, side);
    };

    ctx.fillStyle = "#bcd9f2";
    ctx.fillRect(0, 0, width, horizon);
    ctx.fillStyle = "#93a878";
    ctx.fillRect(0, horizon, width, height - horizon);
    for (const { places } of around(land.rivers, car.point, furthest)) line(places.map(local), 120, "#9fd0ea");

    const roads = around(land.ways, car.point, furthest).map(({ thing, places }) => {
        const lanes = Number.parseInt(thing.lanes) || usualLanes[thing.kind];
        return { points: places.map(local), lanes, width: lanes * laneWidth };
    });
    for (const road of roads) {
        line(road.points, road.width + 2.5, "#575c66");
        for (const point of road.points) if (point[1] > closest) disc(point, road.width / 2 + 1.2, "#575c66");
    }
    // Edge lines, and dashes between lanes where they can still be told apart.
    for (const road of roads) {
        line(road.points, 0.35, "#e5e7eb", -road.width / 2);
        line(road.points, 0.35, "#e5e7eb", road.width / 2);
        for (let lane = 1; lane < road.lanes; lane++) {
            let gone = 0;
            for (let i = 1; i < road.points.length; i++) {
                const [a, b] = [road.points[i - 1], road.points[i]];
                const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
                if (Math.min(a[1], b[1]) < 450) {
                    const at = share => [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
                    for (let start = Math.floor(gone / 12) * 12 - gone; start < long; start += 12) {
                        const [from, to] = [Math.max(0, start), Math.min(long, start + 5)];
                        if (to > from) band(at(from / long), at(to / long), 0.3, "#e5e7eb", lane * laneWidth - road.width / 2);
                    }
                }
                gone += long;
            }
        }
    }
    // The ways on from the fork, each in the colour of its sign.
    branches.forEach((places, i) => line(places.map(local), 2.6, branchColours[i % 4]));

    fill([[0, back + 7], [-3, back - 4], [0, back - 1.5], [3, back - 4]], "#111827");
    fill([[0, back + 5.5], [-2, back - 2.8], [0, back - 0.6], [2, back - 2.8]], "#facc15");
}
