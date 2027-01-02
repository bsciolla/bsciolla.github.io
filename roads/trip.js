// One journey: where the car is on its route, the next signed fork to stop at, and what is chosen.
import { bearing, distance, forkAt, onward } from "./network.js";
import { ends, near, route } from "./route.js";

export const stopShort = 150;       // metres before a fork that the car stops to choose

// Metres from the beginning to every point of a path.
function measure(data, path) {
    const lengths = [0];
    for (let k = 1; k < path.length; k++) {
        lengths.push(lengths[k - 1] + distance(data.points[path[k - 1]], data.points[path[k]]));
    }
    return lengths;
}
export const total = trip => trip.lengths.at(-1);

// The next stop beyond point `after` of the path: a fork with signs, or the end. Forks without any
// are driven straight through, on the route.
function lookAhead(trip, after) {
    const { data, network, path, lengths } = trip;
    for (let k = after + 1; k < path.length - 1; k++) {
        if (onward(network, path[k], path[k - 1]).length < 2) continue;
        const fork = forkAt(data, network, path[k - 1], path[k]);
        if (!fork.known) continue;
        // Short of the fork, but past the one just chosen at.
        const past = after ? Math.min(lengths[after] + 10, lengths[k] - 1) : 0;
        trip.stop = { k, fork, at: Math.max(trip.at, past, lengths[k] - stopShort) };
        return;
    }
    trip.stop = { k: path.length - 1, fork: null, at: total(trip) };
}

// From one [lon, lat] to another, or null if the motorways don't join them. `joined` is `ends()`,
// worth keeping from one trip to the next.
export function createTrip(data, network, from, to, joined = ends(data, network)) {
    const goals = near(data, joined.goals, to);
    const path = route(data, network, near(data, joined.starts, from), goals);
    if (!path || path.length < 2) return null;
    const trip = { data, network, goals, path, lengths: measure(data, path), at: 0, forks: 0, right: 0, done: false };
    lookAhead(trip, 0);
    return trip;
}

// Takes way `i` of the fork stopped at: "suggested", "detour" (a new route from there), or
// "dead end" when the destination can't be reached that way and the choice is still to be made.
export function choose(trip, i) {
    const { stop, data, network, path } = trip;
    const branch = stop.fork?.branches[i];
    if (!branch || trip.at < stop.at) return null;
    let result = "suggested";
    if (branch.to !== path[stop.k + 1]) {
        const rest = route(data, network, [{ i: branch.to }], trip.goals, stop.fork.at);
        if (!rest) {
            stop.missed = true;
            return "dead end";
        }
        trip.path = [...path.slice(0, stop.k + 1), ...rest];
        trip.lengths = measure(data, trip.path);
        result = "detour";
    }
    trip.forks++;
    if (result === "suggested" && !stop.missed) trip.right++;
    lookAhead(trip, stop.k);
    return result;
}

// Moves the car towards the next stop. True once it is there.
export function advance(trip, metres) {
    trip.at = Math.min(trip.stop.at, trip.at + metres);
    if (trip.at < trip.stop.at) return false;
    if (!trip.stop.fork) trip.done = true;
    return true;
}

// The index of the path's point at or just before so many metres.
function indexAt(trip, metres) {
    let low = 0;
    let high = trip.lengths.length - 2;
    while (low < high) {
        const middle = (low + high + 1) >> 1;
        if (trip.lengths[middle] <= metres) low = middle;
        else high = middle - 1;
    }
    return low;
}

// The [lon, lat] that far along the route.
export function placeAt(trip, metres) {
    const k = indexAt(trip, metres);
    const [a, b] = [trip.data.points[trip.path[k]], trip.data.points[trip.path[k + 1]]];
    const piece = trip.lengths[k + 1] - trip.lengths[k];
    const share = piece ? Math.max(0, Math.min(1, (metres - trip.lengths[k]) / piece)) : 0;
    return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
}

// Where the car is, which way it points, and the road it is on.
export function carAt(trip) {
    const k = indexAt(trip, trip.at);
    const behind = placeAt(trip, Math.max(0, Math.min(trip.at - 15, total(trip) - 40)));
    const ahead = placeAt(trip, Math.min(total(trip), Math.max(trip.at + 25, 40)));
    const step = trip.network.out.get(trip.path[k]).find(each => each.to === trip.path[k + 1]);
    return { point: placeAt(trip, trip.at), heading: bearing(behind, ahead), way: step.way };
}
