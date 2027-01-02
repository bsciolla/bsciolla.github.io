// The page: choosing a trip on the map, then driving it fork by fork.
import { buildNetwork, distance, headingWord, offset } from "./network.js";
import { ends } from "./route.js";
import { advance, carAt, choose, createTrip, total } from "./trip.js";
import { branchColours, drawView, scenery } from "./view.js";
import { drawMap, toPlace } from "./map.js";

const $ = id => document.getElementById(id);
const miniAcross = 8000;        // metres shown by the little map: about a quarter of the city

// Anything from the map data goes in as text, never as markup.
function element(parent, tag, text = "", className = "") {
    const made = parent.appendChild(document.createElement(tag));
    made.textContent = text;
    made.className = className;
    return made;
}

const data = await (await fetch("roads/data.json")).json();
const network = buildNetwork(data);
const joined = ends(data, network);
const land = scenery(data);

const chosen = { from: null, to: null };
const planView = { centre: data.towns.find(town => town.name === "Lyon").at, scale: 0 };
let trip = null;
let driving = false;
let showRoute = true;
let message = "";

// Sizes a canvas for the screen's pixels and gives back its context.
function sized(canvas, width, height) {
    const ratio = window.devicePixelRatio;
    if (canvas.width !== Math.round(width * ratio) || canvas.height !== Math.round(height * ratio)) {
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
        canvas.width = Math.round(width * ratio);
        canvas.height = Math.round(height * ratio);
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    return ctx;
}

const routePlaces = () => trip.path.map(i => data.points[i]);
const planSize = () => {
    const width = document.body.clientWidth;
    return [width, Math.round(Math.max(320, Math.min(window.innerHeight * 0.7, width)))];
};

function paintPlan() {
    const [width, height] = planSize();
    planView.scale ||= Math.min(width, height) / 30_000;
    drawMap(sized($("map"), width, height), data, land, planView, width, height,
        { path: trip && routePlaces(), from: chosen.from, to: chosen.to });
}

function paintDrive() {
    const width = document.body.clientWidth;
    // What is left under the signs, so that all of it is on screen at once.
    const height = Math.round(Math.max(240, Math.min(window.innerHeight - 430, width * 0.75)));
    const car = carAt(trip);
    const fork = trip.stop.fork;
    const waiting = fork && trip.at >= trip.stop.at;
    const branches = waiting ? fork.branches.map(branch => branch.path.map(i => data.points[i])) : [];
    drawView(sized($("view"), width, height), land, width, height, car, branches);

    const side = Math.round(Math.max(130, Math.min(280, width * 0.28)));
    drawMap(sized($("mini"), side, side), data, land, { centre: car.point, scale: side / miniAcross }, side, side,
        { path: showRoute && routePlaces(), to: chosen.to, car });

    const road = car.way.ref ?? (car.way.kind === "link" ? "slip road" : "expressway");
    const km = ((total(trip) - trip.at) / 1000).toFixed(1);
    $("status").textContent = `On ${road} · heading ${headingWord(car.heading)} · ${km} km to go`
        + ` · suggested way taken ${trip.right}/${trip.forks}`;
    $("message").textContent = message;
}

const refClass = ref => /^[AN]/.test(ref) ? "ref red" : /^[DM]/.test(ref) ? "ref yellow" : "ref";

// One lane's or one way's worth of sign.
function names(box, refs, places) {
    const row = element(box, "div", "", "refs");
    for (const ref of refs) element(row, "span", ref, refClass(ref));
    for (const name of places) element(box, "div", name);
}

// The panels over the road at the fork stopped at, or the end of the trip.
function showSigns() {
    const signs = $("signs");
    signs.replaceChildren();
    if (trip.done) {
        element(signs, "h2", `Arrived. Suggested way taken at ${trip.right} of ${trip.forks} forks.`);
        const again = element(signs, "button", "Same trip again");
        again.addEventListener("click", go);
        const other = element(signs, "button", "New trip");
        other.addEventListener("click", plan);
        return;
    }
    const { fork } = trip.stop;
    if (!fork || trip.at < trip.stop.at) return;
    const gantry = element(signs, "div", "", "gantry");
    const straight = fork.branches.reduce((a, b) => Math.abs(b.turn) < Math.abs(a.turn) ? b : a);
    fork.branches.forEach((branch, i) => {
        const panel = element(gantry, "button", "", `panel ${branch.road}`);
        panel.type = "button";
        panel.style.borderBottomColor = branchColours[i % 4];
        element(panel, "div", branch === straight ? "↑" : branch.side < straight.side ? "↖" : "↗", "arrow");
        if (fork.exit && branch.kind === "link") element(panel, "span", `Sortie ${fork.exit}`, "exit");
        const known = branch.names.length + branch.refs.length > 0;
        const refs = branch.refs.length ? branch.refs : branch.ref ? [branch.ref] : [];
        names(panel, refs, known ? branch.names : []);
        if (!known) element(panel, "small", "no sign mapped");
        else if (branch.inferred) element(panel, "small", "worked out from earlier signs");
        panel.addEventListener("click", () => take(i));
    });
    if (!fork.signs) return;
    element(signs, "p", "Lane by lane:", "caption");
    const lanes = element(signs, "div", "", "lanes");
    for (const lane of fork.signs) {
        const box = element(lanes, "div", "", "lane");
        names(box, lane.refs, lane.names);
    }
}

function take(i) {
    if (!driving || trip.done) return;
    const result = choose(trip, i);
    if (!result) return;
    message = {
        suggested: "✓ That's the suggested way.",
        detour: "↪ Not the suggested way: here is a new route from there.",
        "dead end": "✗ That way leaves the motorways, with no way back to your destination. Choose again."
    }[result];
    if (result !== "dead end") showSigns();
    paintDrive();
}

let before = null;
function frame(now) {
    const seconds = before === null ? 0 : Math.min(0.05, (now - before) / 1000);
    before = now;
    if (driving && !trip.done && (trip.at < trip.stop.at || !trip.stop.fork)) {
        // Brisk on the open road: no stretch takes more than a few seconds.
        trip.pace ||= Math.max(250, (trip.stop.at - trip.at) / 4);
        if (advance(trip, trip.pace * seconds)) {
            trip.pace = 0;
            showSigns();
        }
        paintDrive();
    }
    requestAnimationFrame(frame);
}

function plan() {
    driving = false;
    $("planning").hidden = false;
    $("driving").hidden = true;
    describe();
}

function go() {
    trip = createTrip(data, network, chosen.from, chosen.to, joined);
    if (!trip) return;
    driving = true;
    message = "";
    $("planning").hidden = true;
    $("driving").hidden = false;
    showSigns();
    paintDrive();
}

// Moves and zooms the big map to show all of some places.
function fit(places) {
    const [width, height] = planSize();
    const lons = places.map(place => place[0]);
    const lats = places.map(place => place[1]);
    const low = [Math.min(...lons), Math.min(...lats)];
    const high = [Math.max(...lons), Math.max(...lats)];
    const [east, north] = offset(low, high);
    planView.centre = [(low[0] + high[0]) / 2, (low[1] + high[1]) / 2];
    planView.scale = Math.min((width - 80) / east, (height - 80) / north, 0.08);
}

// What is chosen so far, and the suggested route once both ends are.
function describe() {
    trip = chosen.from && chosen.to ? createTrip(data, network, chosen.from, chosen.to, joined) : null;
    $("go").disabled = !trip;
    $("summary").textContent = trip ? `Suggested route: ${(total(trip) / 1000).toFixed(1)} km.`
        : !chosen.from ? "Click the map where you start, or pick a town."
            : !chosen.to ? "Now click your destination, or pick a town."
                : "The motorways don't join these two: choose another end.";
    if (trip) fit([chosen.from, chosen.to, ...routePlaces()]);
    paintPlan();
}

// Names a place for the town lists: the town itself if it is close, or else none.
function townFor(place) {
    const town = data.towns.find(each => distance(each.at, place) < 100);
    return town ? town.name : "";
}

function set(end, place) {
    chosen[end] = place;
    $(end).value = place ? townFor(place) : "";
    describe();
}

for (const end of ["from", "to"]) {
    const list = $(end);
    element(list, "option", "on the map…").value = "";
    for (const town of [...data.towns].sort((a, b) => a.name.localeCompare(b.name, "fr"))) {
        element(list, "option", town.name).value = town.name;
    }
    list.addEventListener("change", () => {
        const town = data.towns.find(each => each.name === list.value);
        if (town) planView.centre = town.at;
        set(end, town?.at ?? null);
        list.blur();
    });
}

// The big map: drag to move it, wheel to zoom, click to set the two ends.
let press = null;
$("map").addEventListener("pointerdown", event => {
    press = { x: event.clientX, y: event.clientY, centre: planView.centre, dragged: false };
    $("map").setPointerCapture(event.pointerId);
});
$("map").addEventListener("pointermove", event => {
    if (!press) return;
    const [dx, dy] = [event.clientX - press.x, event.clientY - press.y];
    press.dragged ||= Math.hypot(dx, dy) > 6;
    if (!press.dragged) return;
    planView.centre = toPlace({ centre: press.centre, scale: planView.scale }, 0, 0, -dx, -dy);
    paintPlan();
});
$("map").addEventListener("pointerup", event => {
    if (press && !press.dragged) {
        const box = $("map").getBoundingClientRect();
        const place = toPlace(planView, box.width, box.height, event.clientX - box.left, event.clientY - box.top);
        if (!chosen.from || chosen.to) {
            set("to", null);
            set("from", place);
        } else set("to", place);
    }
    press = null;
});
$("map").addEventListener("pointercancel", () => { press = null; });

function zoom(factor, x, y) {
    const [width, height] = planSize();
    const held = toPlace(planView, width, height, x, y);
    planView.scale = Math.max(0.005, Math.min(0.5, planView.scale * factor));
    // What was under the pointer stays there.
    const now = toPlace(planView, width, height, x, y);
    planView.centre = [planView.centre[0] + held[0] - now[0], planView.centre[1] + held[1] - now[1]];
    paintPlan();
}
$("map").addEventListener("wheel", event => {
    event.preventDefault();
    const box = $("map").getBoundingClientRect();
    zoom(event.deltaY < 0 ? 1.25 : 0.8, event.clientX - box.left, event.clientY - box.top);
}, { passive: false });
$("closer").addEventListener("click", () => zoom(1.5, planSize()[0] / 2, planSize()[1] / 2));
$("further").addEventListener("click", () => zoom(1 / 1.5, planSize()[0] / 2, planSize()[1] / 2));

$("go").addEventListener("click", go);
$("new").addEventListener("click", plan);
$("route").addEventListener("change", event => {
    showRoute = event.currentTarget.checked;
    event.currentTarget.blur();
    paintDrive();
});

window.addEventListener("keydown", event => {
    if (!driving || event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
    const key = event.key;
    const ways = trip.stop.fork?.branches;
    if (key === "Escape") plan();
    else if (key.toLowerCase() === "h") $("route").click();
    else if (key === " ") {
        event.preventDefault();
        if (advance(trip, Infinity)) {
            trip.pace = 0;
            showSigns();
            paintDrive();
        }
    } else if (ways) {
        if (key.startsWith("Arrow")) event.preventDefault();
        if (key >= "1" && key <= "4") take(Number(key) - 1);
        else if (key === "ArrowLeft") take(0);
        else if (key === "ArrowRight") take(ways.length - 1);
        else if (key === "ArrowUp") take(ways.reduce((best, way, i) => Math.abs(way.turn) < Math.abs(ways[best].turn) ? i : best, 0));
    }
});
window.addEventListener("resize", () => driving ? paintDrive() : paintPlan());
plan();
requestAnimationFrame(frame);
