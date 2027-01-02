// Fetches the motorways and expressways around Lyon from OpenStreetMap, through the Overpass
// service, and writes them trimmed to roads/data.json. Run it again to refresh the data:
//     node roads-tools/fetch.mjs
// Map data © OpenStreetMap contributors, under the ODbL.
import { writeFileSync } from "node:fs";

const bbox = "45.45,4.45,46.05,5.35";   // south, west, north, east: about 35 km around Lyon
const query = `[out:json][timeout:180];
way["highway"~"^(motorway|trunk|motorway_link|trunk_link)$"](${bbox});
out body geom;
node["highway"="motorway_junction"](${bbox});
out body;
node["place"~"^(city|town)$"](${bbox});
out body;
way["waterway"="river"]["name"~"^(Le |La )?(Rhône|Saône)$"](${bbox});
out geom;`;

const response = await fetch("https://overpass-api.de/api/interpreter", {
    method: "POST",
    headers: { "User-Agent": "road-quiz/1.0", Accept: "application/json" },
    body: new URLSearchParams({ data: query })
});
if (!response.ok) throw new Error(`Overpass answered ${response.status}: ${(await response.text()).slice(0, 300)}`);
const text = await response.text();
const { elements } = JSON.parse(text);

const round = value => Math.round(value * 1e5) / 1e5;      // about a metre
const points = [];
const known = new Map();    // OpenStreetMap node id -> index in `points`
const point = (id, { lon, lat }) => {
    if (!known.has(id)) known.set(id, points.push([round(lon), round(lat)]) - 1);
    return known.get(id);
};

// The tags kept, under shorter names.
const kept = {
    ref: "ref", lanes: "lanes", "turn:lanes": "turn", destination: "dest", "destination:ref": "destRef",
    "destination:lanes": "destLanes", "destination:ref:lanes": "destRefLanes"
};

const ways = [];
const rivers = [];
const towns = [];
const junctions = [];
for (const element of elements) {
    const tags = element.tags ?? {};
    if (element.type === "way" && tags.highway) {
        const way = {
            kind: tags.highway.endsWith("_link") ? "link" : tags.highway,
            n: element.nodes.map((id, i) => point(id, element.geometry[i]))
        };
        // Motorways and their slip roads are one way unless they say otherwise.
        const oneway = tags.oneway ?? (tags.highway.startsWith("motorway") || tags.junction === "roundabout" ? "yes" : "no");
        if (oneway === "-1") way.n.reverse();
        if (oneway === "yes" || oneway === "-1") way.oneway = true;
        for (const [tag, name] of Object.entries(kept)) if (tags[tag]) way[name] = tags[tag];
        ways.push(way);
    } else if (element.type === "way") {
        // Rivers are only scenery: every third point is plenty.
        rivers.push(element.geometry.filter((_, i, all) => i % 3 === 0 || i === all.length - 1)
            .map(({ lon, lat }) => [round(lon), round(lat)]));
    } else if (tags.place) {
        towns.push({ name: tags.name, city: tags.place === "city", at: [round(element.lon), round(element.lat)] });
    } else {
        junctions.push(element);
    }
}
// Only now that every road point is known.
const exits = junctions.filter(node => known.has(node.id))
    .map(node => ({ i: known.get(node.id), ref: node.tags.ref, name: node.tags.name }));

const out = JSON.stringify({ fetched: new Date().toISOString().slice(0, 10), points, ways, exits, towns, rivers });
writeFileSync(new URL("../roads/data.json", import.meta.url), out);
console.log(`received ${(Buffer.byteLength(text) / 1e6).toFixed(1)} MB, kept ${(Buffer.byteLength(out) / 1e6).toFixed(1)} MB`);
console.log(`${ways.length} road pieces, ${points.length} points, ${exits.length} exits, ${towns.length} towns, ${rivers.length} river pieces`);
