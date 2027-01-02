// Maps with north at the top: the big one for choosing a trip, and the little one while driving.
import { moved, offset } from "./network.js";
import { around } from "./view.js";

const roads = {     // colour, and width in pixels
    link: ["#a8b3c4", 1],
    trunk: ["#15803d", 2],
    motorway: ["#1d4ed8", 2.5]
};

// A view is what is at the middle and the pixels per metre.
export function toScreen({ centre, scale }, width, height, place) {
    const [east, north] = offset(centre, place);
    return [width / 2 + east * scale, height / 2 - north * scale];
}
export const toPlace = ({ centre, scale }, width, height, x, y) =>
    moved(centre, (x - width / 2) / scale, (height / 2 - y) / scale);

// `extras`: path (a list of places), from and to (places), car ({ point, heading }).
export function drawMap(ctx, data, land, view, width, height, { path, from, to, car } = {}) {
    const project = place => toScreen(view, width, height, place);
    const line = (places, colour, wide) => {
        ctx.strokeStyle = colour;
        ctx.lineWidth = wide;
        ctx.beginPath();
        for (const place of places) ctx.lineTo(...project(place));
        ctx.stroke();
    };
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(0, 0, width, height);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const reach = Math.hypot(width, height) / 2 / view.scale;
    for (const { places } of around(land.rivers, view.centre, reach)) line(places, "#a5d8f3", Math.max(3, 80 * view.scale));
    const near = around(land.ways, view.centre, reach);
    for (const kind of ["link", "trunk", "motorway"]) {
        const [colour, wide] = roads[kind];
        for (const { thing, places } of near) if (thing.kind === kind) line(places, colour, wide);
    }
    if (path) line(path, "#db2777cc", 5);

    const written = [];
    for (const town of [...data.towns].sort((a, b) => (b.name === "Lyon") - (a.name === "Lyon") || b.city - a.city)) {
        const [x, y] = project(town.at);
        ctx.font = town.city ? "bold 14px sans-serif" : "12px sans-serif";
        const half = ctx.measureText(town.name).width / 2 + 3;
        if (written.some(other => Math.abs(other.x - x) < other.half + half && Math.abs(other.y - y) < 15)) continue;
        written.push({ x, y, half });
        ctx.lineWidth = 3;
        ctx.strokeStyle = "#f4f1ea";
        ctx.strokeText(town.name, x, y);
        ctx.fillStyle = "#3f3f46";
        ctx.fillText(town.name, x, y);
    }

    for (const [place, letter, colour] of [[from, "A", "#16a34a"], [to, "B", "#dc2626"]]) {
        if (!place) continue;
        const [x, y] = project(place);
        ctx.fillStyle = colour;
        ctx.beginPath();
        ctx.arc(x, y, 11, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.font = "bold 13px sans-serif";
        ctx.fillText(letter, x, y + 1);
    }
    if (car) arrow(ctx, ...project(car.point), car.heading, 1);

    // North is always up.
    ctx.fillStyle = "#111827";
    ctx.font = "bold 13px sans-serif";
    ctx.fillText("N", 14, 30);
    arrow(ctx, 14, 14, 0, 0.6, "#111827");
}

function arrow(ctx, x, y, heading, size, colour = "#facc15") {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(heading);
    ctx.scale(size, size);
    ctx.fillStyle = colour;
    ctx.strokeStyle = "#111827";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -13);
    ctx.lineTo(9, 10);
    ctx.lineTo(0, 5);
    ctx.lineTo(-9, 10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}
