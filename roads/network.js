// The road data as a network: distances, ways onward, and what is signposted at a fork.

const metresPerDegree = 111_320;
const signReach = 600;      // metres followed down a branch in search of its signs

// [east, north] in metres from one [lon, lat] to another, near enough at this size.
export function offset(from, to) {
    return [
        (to[0] - from[0]) * metresPerDegree * Math.cos(from[1] * Math.PI / 180),
        (to[1] - from[1]) * metresPerDegree
    ];
}
// The [lon, lat] that far east and north of another.
export const moved = (from, east, north) => [
    from[0] + east / (metresPerDegree * Math.cos(from[1] * Math.PI / 180)),
    from[1] + north / metresPerDegree
];
export const distance = (from, to) => Math.hypot(...offset(from, to));
// Compass bearing in radians: 0 north, clockwise.
export const bearing = (from, to) => Math.atan2(...offset(from, to));
export const wrap = angle => angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));

const compass = ["north", "north-east", "east", "south-east", "south", "south-west", "west", "north-west"];
export const headingWord = heading => compass[(Math.round(heading / (Math.PI / 4)) + 8) % 8];

const add = (map, key, value) => (map.get(key) ?? map.set(key, []).get(key)).push(value);

// For every point, the steps that leave it and those that arrive, in the direction of travel.
export function buildNetwork({ ways }) {
    const out = new Map();
    const into = new Map();
    const step = (way, from, to) => {
        const each = { way, from, to };
        add(out, from, each);
        add(into, to, each);
    };
    for (const way of ways) {
        for (let i = 0; i + 1 < way.n.length; i++) {
            step(way, way.n[i], way.n[i + 1]);
            if (!way.oneway) step(way, way.n[i + 1], way.n[i]);
        }
    }
    return { out, into };
}

// The steps on from a point, turning back not counted.
export const onward = (network, at, from) => (network.out.get(at) ?? []).filter(step => step.to !== from);

// The place `metres` along a path of points, or its end if it is shorter.
export function along(data, path, metres) {
    let gone = 0;
    for (let i = 1; i < path.length; i++) {
        const [a, b] = [data.points[path[i - 1]], data.points[path[i]]];
        const piece = distance(a, b);
        if (piece > 0 && gone + piece >= metres) {
            const share = (metres - gone) / piece;
            return [a[0] + (b[0] - a[0]) * share, a[1] + (b[1] - a[1]) * share];
        }
        gone += piece;
    }
    return data.points[path.at(-1)];
}

// Follows the road on from a step (or back along it) until it splits or `reach` metres have gone.
// Returns the points passed and the ways taken, in the order walked.
export function follow(data, network, first, reach, backwards = false) {
    const next = backwards ? network.into : network.out;
    const start = step => backwards ? step.to : step.from;
    const end = step => backwards ? step.from : step.to;
    const path = [start(first)];
    const ways = [];
    const seen = new Set(path);
    let gone = 0;
    let step = first;
    while (step) {
        const here = end(step);
        gone += distance(data.points[start(step)], data.points[here]);
        path.push(here);
        if (ways.at(-1) !== step.way) ways.push(step.way);
        if (gone >= reach || seen.has(here)) break;
        seen.add(here);
        const choices = (next.get(here) ?? []).filter(each => end(each) !== start(step));
        step = choices.length === 1 ? choices[0] : null;
    }
    return { path, ways };
}

// Two spellings of one name: "Saint Étienne" and "Saint-Étienne", "A 43" and "A43".
export const plain = name => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/[-'’.]/g, " ").replace(/\s+/g, " ").trim().replace(/^([a-z]{1,2}) (\d+)$/, "$1$2");

const list = text => text ? text.split(";").map(s => s.trim()).filter(s => s && s !== "none") : [];

// Each name once, however it is spelt.
const unique = names => [...new Map(names.map(name => [plain(name), name])).values()];

// The place names on a way's signs. Road numbers are apart, in `refsOn`.
const onSigns = (way, tags) => unique(tags.flatMap(tag => way[tag] ? way[tag].split("|").flatMap(list) : []));
export const namesOn = way => onSigns(way, ["dest", "destLanes"]);
export const refsOn = way => onSigns(way, ["destRef", "destRefLanes"]);

// What each lane's sign says, left to right: [{ refs, names, arrows }], or null if not mapped.
export function lanesOf(way) {
    if (!way.destLanes && !way.destRefLanes) return null;
    const split = value => value ? value.split("|") : [];
    const [names, refs, arrows] = [split(way.destLanes), split(way.destRefLanes), split(way.turn)];
    return Array.from({ length: Math.max(names.length, refs.length, Number(way.lanes) || 0) },
        (_, i) => ({ names: list(names[i]), refs: list(refs[i]), arrows: list(arrows[i]) }));
}

// The fork met at `at`, coming from `from`: each way on, from left to right, with its signs.
export function forkAt(data, network, from, at) {
    const arriving = network.into.get(at).find(step => step.from === from);
    const approach = follow(data, network, arriving, 350, true);
    const heading = bearing(along(data, approach.path, 80), data.points[at]);
    const here = data.points[at];

    const branches = onward(network, at, from).map(step => {
        const ahead = follow(data, network, step, signReach);
        const signed = ahead.ways.find(way => namesOn(way).length || refsOn(way).length);
        const [east, north] = offset(here, along(data, ahead.path, 120));
        return {
            to: step.to,
            path: ahead.path,
            kind: step.way.kind,
            lanes: Number(step.way.lanes) || null,
            // The road it leads to: "link" if it is still only a slip road after all that way.
            road: ahead.ways.find(way => way.kind !== "link")?.kind ?? "link",
            ref: ahead.ways.find(way => way.ref)?.ref,
            names: signed ? namesOn(signed) : [],
            refs: signed ? refsOn(signed) : [],
            // Metres to the right of straight on: this orders the ways from left to right.
            side: east * Math.cos(heading) - north * Math.sin(heading),
            turn: wrap(Math.atan2(east, north) - heading)
        };
    }).sort((a, b) => a.side - b.side);

    // Signs are often mapped only lane by lane before the fork. If the ways on have between them just
    // that many lanes, a way without signs has those of its lanes, counted from the left.
    const signs = lanesOf(arriving.way);
    if (signs && branches.every(branch => branch.lanes)
        && branches.reduce((sum, branch) => sum + branch.lanes, 0) === signs.length) {
        let first = 0;
        for (const branch of branches) {
            const own = signs.slice(first, first + branch.lanes);
            first += branch.lanes;
            if (branch.names.length || branch.refs.length) continue;
            branch.names = unique(own.flatMap(lane => lane.names));
            branch.refs = unique(own.flatMap(lane => lane.refs));
            branch.inferred = branch.names.length + branch.refs.length > 0;
        }
    }

    // A single way on with no signs of its own gets what those before the fork add to the others.
    const unsigned = branches.filter(branch => !branch.names.length && !branch.refs.length);
    if (unsigned.length === 1) {
        const others = new Set(branches.flatMap(branch => [...branch.names, ...branch.refs].map(plain)));
        const rest = name => !others.has(plain(name));
        unsigned[0].names = namesOn(arriving.way).filter(rest);
        unsigned[0].refs = refsOn(arriving.way).filter(rest);
        unsigned[0].inferred = unsigned[0].names.length + unsigned[0].refs.length > 0;
    }

    return {
        at, from, heading, branches, signs,
        known: Boolean(signs) || branches.some(branch => branch.names.length || branch.refs.length),
        exit: data.exits.find(exit => exit.i === at)?.ref,
        ref: arriving.way.ref
    };
}
