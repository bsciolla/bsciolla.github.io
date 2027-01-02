// The suggested way between two places: the quickest over the motorways and expressways.
import { distance } from "./network.js";

const speeds = { motorway: 110, trunk: 90, link: 50 };      // km/h
const seconds = (data, step) => distance(data.points[step.from], data.points[step.to]) / speeds[step.way.kind] * 3.6;

class Queue {       // smallest first
    items = [];
    push(cost, value) {
        const { items } = this;
        let i = items.push([cost, value]) - 1;
        while (i > 0) {
            const up = (i - 1) >> 1;
            if (items[up][0] <= cost) break;
            [items[i], items[up]] = [items[up], items[i]];
            i = up;
        }
    }
    pop() {
        const { items } = this;
        const top = items[0];
        const last = items.pop();
        if (items.length) {
            items[0] = last;
            let i = 0;
            for (;;) {
                let least = i;
                for (const child of [2 * i + 1, 2 * i + 2]) {
                    if (child < items.length && items[child][0] < items[least][0]) least = child;
                }
                if (least === i) break;
                [items[i], items[least]] = [items[least], items[i]];
                i = least;
            }
        }
        return top;
    }
}

// Every point that can be got to from `start`, or (with `network.into`) that can get to it.
function reached(map, start, end) {
    const seen = new Set([start]);
    const waiting = [start];
    while (waiting.length) {
        for (const step of map.get(waiting.pop()) ?? []) {
            if (!seen.has(step[end])) {
                seen.add(step[end]);
                waiting.push(step[end]);
            }
        }
    }
    return seen;
}

// The points of the motorways and expressways a trip can start at, and those it can end at: those
// joined to the main body of the network, not the stubs cut off at the edge of the data.
export function ends(data, network) {
    const main = [...new Set(data.ways.filter(way => way.kind !== "link").flatMap(way => way.n))];
    let best = { size: -1 };
    for (let k = 0; k < 12; k++) {
        const hub = main[Math.floor((k + 0.5) * main.length / 12)];
        const onFrom = reached(network.out, hub, "to");
        const backTo = reached(network.into, hub, "from");
        let size = 0;
        for (const point of onFrom) if (backTo.has(point)) size++;
        if (size > best.size) best = { size, onFrom, backTo };
    }
    return { starts: main.filter(i => best.backTo.has(i)), goals: main.filter(i => best.onFrom.has(i)) };
}

// The points of a list about as close to a place as the closest: within `slack` metres of it, so that
// both carriageways are there to choose from.
export function near(data, points, place, slack = 600) {
    const found = points.map(i => ({ i, metres: distance(place, data.points[i]) }));
    const nearest = found.reduce((a, b) => b.metres < a.metres ? b : a).metres;
    return found.filter(each => each.metres <= nearest + slack);
}

// The quickest path from one of `starts` to one of `goals` ([{ i, metres }]), as a list of points,
// or null. `back` is a point not to turn back to from a start.
export function route(data, network, starts, goals, back = null) {
    const wanted = new Map(goals.map(({ i, metres = 0 }) => [i, metres / 5]));
    const cost = new Map();
    const before = new Map();
    const queue = new Queue();
    for (const { i, metres = 0 } of starts) {
        cost.set(i, metres / 5);      // getting to the road is slow: the nearest is preferred
        queue.push(metres / 5, i);
    }
    let best = null;
    let bestCost = Infinity;
    while (queue.items.length) {
        const [so, at] = queue.pop();
        if (so >= bestCost) break;
        if (so > cost.get(at)) continue;
        if (wanted.has(at) && so + wanted.get(at) < bestCost) {
            best = at;
            bestCost = so + wanted.get(at);
        }
        const from = before.get(at) ?? back;
        for (const step of network.out.get(at) ?? []) {
            if (step.to === from) continue;
            const then = so + seconds(data, step);
            if (then < (cost.get(step.to) ?? Infinity)) {
                cost.set(step.to, then);
                before.set(step.to, at);
                queue.push(then, step.to);
            }
        }
    }
    if (best === null) return null;
    const path = [best];
    while (before.has(path[0])) path.unshift(before.get(path[0]));
    return path;
}
