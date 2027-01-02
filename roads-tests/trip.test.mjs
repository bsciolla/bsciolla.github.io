import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { along, buildNetwork, forkAt, lanesOf, namesOn, plain, refsOn } from "../roads/network.js";
import { ends, route } from "../roads/route.js";
import { advance, carAt, choose, createTrip, stopShort, total } from "../roads/trip.js";

const at = (east, north) => [4.85 + east / 77_800, 45.75 + north / 111_320];
const motorway = (n, more) => ({ kind: "motorway", oneway: true, ref: "A 1", n, ...more });
const link = (n, more) => ({ kind: "link", oneway: true, n, ...more });

// North for 2 km, then round by another carriageway to the start, with a slip road off half way up.
// `rejoin` leads the slip road back on; without it, it goes nowhere.
function world({ before = {}, on = { dest: "Paris" }, off = { dest: "Bron;Lyon" }, rejoin = false } = {}) {
    const points = [at(0, 0), at(0, 1000), at(0, 2000), at(150, 1200), at(0, 2600), at(-300, 2000), at(-300, 0)];
    return {
        points,
        ways: [
            motorway([0, 1], before), motorway([1, 2], on), motorway([2, 4]), motorway([4, 5, 6, 0]),
            link(rejoin ? [1, 3, 2] : [1, 3], off)
        ],
        exits: [{ i: 1, ref: "4" }], towns: [], rivers: []
    };
}
const trip = data => createTrip(data, buildNetwork(data), data.points[0], data.points[4]);

test("the ways of a fork, from left to right, with their signs", () => {
    const data = world({ off: { dest: "Bron;Lyon", destRef: "D 383" } });
    const fork = forkAt(data, buildNetwork(data), 0, 1);
    assert.equal(fork.exit, "4");
    assert.deepEqual(fork.branches.map(b => [b.to, b.names, b.refs]), [[2, ["Paris"], []], [3, ["Bron", "Lyon"], ["D 383"]]]);
});

test("a way without signs takes what those before the fork add", () => {
    const data = world({ before: { destLanes: "Paris|Paris;Bron" }, on: {}, off: { dest: "Bron" } });
    const [through] = forkAt(data, buildNetwork(data), 0, 1).branches;
    assert.deepEqual(through.names, ["Paris"]);
    assert.equal(through.inferred, true);
});

test("signs given only on the lanes before a fork go to the ways by their number of lanes", () => {
    const data = world({ before: { lanes: "3", destLanes: "Paris|Lyon|Bron", destRefLanes: "A 7|A 7|D 312" },
        on: { lanes: "2" }, off: { lanes: "1" } });
    const { branches } = forkAt(data, buildNetwork(data), 0, 1);
    assert.deepEqual(branches.map(b => [b.names, b.refs]), [[["Paris", "Lyon"], ["A 7"]], [["Bron"], ["D 312"]]]);
});

test("signs are read lane by lane, road numbers apart", () => {
    const way = { lanes: "3", destRefLanes: "A 6|A 6|", destLanes: "Paris|Paris;Mâcon|Lyon", turn: "through|through|slight_right" };
    assert.deepEqual(lanesOf(way)[1], { names: ["Paris", "Mâcon"], refs: ["A 6"], arrows: ["through"] });
    assert.deepEqual(namesOn(way), ["Paris", "Mâcon", "Lyon"]);
    assert.deepEqual(refsOn(way), ["A 6"]);
    assert.equal(lanesOf({ lanes: "2", dest: "Lyon" }), null);
    assert.equal(plain("A 43"), plain("A43"));
    assert.equal(plain("Saint-Étienne"), plain("Saint Etienne"));
});

test("a place along a road is found between its far-apart points", () => {
    const [lon, lat] = along(world(), [1, 0], 90);
    assert.equal(lon, 4.85);
    assert.ok(Math.abs((at(0, 1000)[1] - lat) * 111_320 - 90) < 0.5);
});

test("the route goes the way the road runs", () => {
    const data = world();
    const network = buildNetwork(data);
    assert.deepEqual(route(data, network, [{ i: 2 }], [{ i: 1 }]), [2, 4, 5, 6, 0, 1]);
    assert.equal(route(data, network, [{ i: 3 }], [{ i: 1 }]), null);
});

test("a place between two carriageways sets off the right way", () => {
    const data = {
        points: [at(0, -2000), at(0, 0), at(0, 2000), at(-100, 2000), at(-100, 0), at(-100, -2000)],
        ways: [motorway([0, 1, 2]), motorway([2, 3]), motorway([3, 4, 5]), motorway([5, 0])],
        exits: [], towns: [], rivers: []
    };
    // The northbound side is nearer, but the destination is south.
    assert.deepEqual(createTrip(data, buildNetwork(data), at(10, 0), at(-100, -2000)).path, [4, 5]);
});

test("the car stops short of the fork, and the suggested way counts", () => {
    const journey = trip(world());
    assert.equal(choose(journey, 0), null, "not there yet");
    assert.equal(advance(journey, Infinity), true);
    assert.ok(Math.abs(total(journey) - 2600) < 2 && Math.abs(journey.at - (1000 - stopShort)) < 2);
    assert.ok(Math.abs(carAt(journey).heading) < 0.01, "heading north");
    assert.equal(choose(journey, 0), "suggested");
    advance(journey, Infinity);
    assert.deepEqual([journey.done, journey.forks, journey.right], [true, 1, 1]);
});

test("a wrong way that can't lead there is refused, and no longer counts as known", () => {
    const journey = trip(world());
    advance(journey, Infinity);
    assert.equal(choose(journey, 1), "dead end");
    assert.equal(choose(journey, 0), "suggested");
    assert.deepEqual([journey.forks, journey.right], [1, 0]);
});

test("a wrong way that can lead there gets a new route", () => {
    const journey = trip(world({ rejoin: true, on: { dest: "Paris" } }));
    advance(journey, Infinity);
    const suggested = journey.stop.fork.branches.findIndex(b => b.to === journey.path[journey.stop.k + 1]);
    assert.equal(choose(journey, 1 - suggested), "detour");
    advance(journey, Infinity);
    assert.deepEqual([journey.done, journey.forks, journey.right], [true, 1, 0]);
});

test("real trips can be driven to the end by following the suggested way", () => {
    const data = JSON.parse(readFileSync(new URL("../roads/data.json", import.meta.url), "utf8"));
    const network = buildNetwork(data);
    const joined = ends(data, network);
    const town = name => data.towns.find(each => each.name === name).at;
    for (const [a, b] of [["Villefranche-sur-Saône", "Bourgoin-Jallieu"], ["Vienne", "Lyon"],
        ["Saint-Chamond", "Meyzieu"], ["Lyon", "Villefranche-sur-Saône"]]) {
        const journey = createTrip(data, network, town(a), town(b), joined);
        assert.ok(journey, `${a} to ${b}`);
        for (let stops = 0; stops < 200 && !journey.done; stops++) {
            advance(journey, Infinity);
            if (!journey.stop.fork) continue;
            const next = journey.path[journey.stop.k + 1];
            const way = journey.stop.fork.branches.findIndex(branch => branch.to === next);
            assert.equal(choose(journey, way), "suggested", `${a} to ${b}`);
        }
        assert.ok(journey.done && journey.forks > 3 && journey.right === journey.forks, `${a} to ${b}`);
    }
});

test("every page module links", async () => {
    await import("../roads/map.js");
    await import("../roads/view.js");
    await import("../roads/trip.js");
});
