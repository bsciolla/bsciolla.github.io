// Curios: a few of them, drawn by lot, lie in each map, and pay the moment the robot picks one up.
// world.find holds their ids, the position here plus one. Saves hold ids: add at the end.
import { config } from "./config.js";
import { EMPTY, PLAIN, ROCK, cellIndex } from "./world.js";

const find = (name, icon, value, fromRow, toRow, note) => ({ name, icon, value, fromRow, toRow, note });
const top = (name, icon, value, note) => find(name, icon, value, 4, 40, note);
const clay = (name, icon, value, note) => find(name, icon, value, 41, 90, note);
const stone = (name, icon, value, note) => find(name, icon, value, 91, 170, note);
const deep = (name, icon, value, note) => find(name, icon, value, 171, 574, note);

export const FINDS = [
    top("Left sock", "🧦", 15, "The right one is presumably further down."),
    top("Teaspoon of destiny", "🥄", 18, "It stirred something once. Nobody remembers what."),
    top("Button off a very important coat", "🔘", 16, "Somebody has been cold ever since."),
    top("Dog's retirement fund", "🦴", 22, "Buried with care. Forgotten with equal care."),
    top("World's Okayest Miner mug", "☕", 25, "Cold tea included."),
    top("Key to nothing in particular", "🔑", 20, "Opens it beautifully."),
    top("Loaded die", "🎲", 24, "It rolls a seven. Somehow."),
    top("Bear with one eye", "🧸", 30, "Has seen things. Half of them."),
    top("Undelivered postcard", "📮", 28, "\"Wish you were here.\" Here is underground."),
    top("Single wellington", "👢", 18, "Still slightly damp."),
    top("Balloon, surprisingly intact", "🎈", 35, "A triumph against all odds."),
    top("Candle stub", "🕯️", 17, "Someone's last bright idea."),
    top("Ball lost in 1974", "⚽", 32, "The neighbour never gave it back."),
    top("Paperclip, bent with ambition", "📎", 15, "It was going to be a sword."),

    clay("Pager, still waiting", "📟", 45, "One missed call: \"mum\"."),
    clay("CD of whale songs", "💿", 48, "Track 4 is mostly complaining."),
    clay("Clock stopped at tea time", "🕰️", 70, "A very British end of the world."),
    clay("Fossil biscuit", "🍪", 42, "Technically still edible. Please don't."),
    clay("Unattractive magnet", "🧲", 55, "It repels on principle."),
    clay("Dented trumpet", "🎺", 75, "Only plays the sad note."),
    clay("IOU from a dwarf", "📜", 60, "\"One beard, returned in good nick.\""),
    clay("Compass that points to snacks", "🧭", 80, "Reliable. Weirdly reliable."),
    clay("Found reading glasses", "👓", 50, "They were on someone's head the whole time."),
    clay("Top hat, crushed but proud", "🎩", 85, "Manners survive anything."),
    clay("Vase, Ming-ish", "🏺", 90, "Emphasis on the ish."),
    clay("Portrait of a stranger", "🖼️", 65, "The eyes follow you. Politely."),
    clay("Diary of a nervous worm", "📕", 58, "\"Tuesday: heard a drill. Again.\""),

    stone("Crown from a school play", "👑", 100, "The king was excellent. Year 4."),
    stone("Telescope. Underground. Why?", "🔭", 120, "Very good view of a rock."),
    stone("Violin with one string", "🎻", 130, "The tiniest orchestra."),
    stone("Dragon's wisdom tooth", "🦷", 160, "The dragon is wiser without it."),
    stone("Glass eye of protection", "🧿", 140, "So far it's protected itself."),
    stone("Urn marked DO NOT SHAKE", "⚱️", 150, "You want to. Don't."),
    stone("Shell, a long way from the sea", "🐚", 110, "Listen: you can hear it being homesick."),
    stone("Ring engraved \"sorry\"", "💍", 190, "It clearly didn't work."),
    stone("Theatre mask, still dramatic", "🎭", 135, "It insists on an entrance."),
    stone("Radio with the shipping forecast", "📻", 170, "\"Dogger, Fisher, mostly rock.\""),
    stone("Conker of legend", "🌰", 105, "Undefeated since 1962."),
    stone("Very small stone head", "🗿", 180, "Big thoughts, limited space."),
    stone("Crystal ball, cloudy", "🔮", 200, "Forecast: rocks, chance of more rocks."),

    deep("Trophy: Best Dig, 1897", "🏆", 240, "Runner-up was a badger. Bitter about it."),
    deep("Pocket dinosaur", "🦕", 320, "Do not feed after midnight, or before."),
    deep("Visitor's library card", "👽", 350, "Overdue by several light years."),
    deep("Hourglass running upwards", "⏳", 300, "You're younger than when you picked it up."),
    deep("Toy saucer, warm to the touch", "🛸", 380, "Probably a toy. Probably."),
    deep("Porcelain dragon, napping", "🐉", 400, "Whisper. Honestly, whisper."),
    deep("Horn of mild summoning", "📯", 260, "Summons someone, eventually, with a sigh."),
    deep("Present addressed to you", "🎁", 420, "The tag says \"Well done, you.\""),
    deep("Chunk of somebody's comet", "☄️", 450, "They want it back."),
    deep("The Golden Teaspoon", "💛", 600, "The one all the other teaspoons spoke of.")
];

export const findAt = (world, index) => FINDS[world.find[index] - 1];

// Rock a curio can be embedded in: nothing that moves or blows up, so that none is ever lost.
const embeds = PLAIN;

const onFloor = (world, column, row) => {
    const index = cellIndex(world, column, row);
    const below = index + world.columns;
    return world.rock[index] === EMPTY && !world.fluid[index] && world.rock[below] !== EMPTY;
};

// Curios and people are rare: the map is cut by depth into slices of at least
// config.generation.screensPerFind screens, and each holds one of each at most. They keep away from
// the edges of their slice, so that two of a kind are never on screen together.
export function slices(world) {
    const screen = config.viewWidth * config.viewHeight / config.cellSize ** 2;   // in cells
    const count = Math.floor(world.columns * world.rows / (screen * config.generation.screensPerFind));
    const height = world.rows / count;
    return Array.from({ length: count }, (_, n) =>
        [Math.round(n * height + height / 5), Math.round((n + 1) * height - height / 5)]);
}

// Draws by lot one of `list` (curios or people) that belongs in a slice and isn't in `grid` yet:
// its id and the rows it may go in, or null.
export function drawOne(list, random, [first, last], grid) {
    const fitting = list.map((_, n) => n + 1).filter(id => !grid.includes(id)
        && list[id - 1].fromRow <= last && list[id - 1].toRow >= first);
    if (!fitting.length) return null;
    const id = fitting[Math.floor(random() * fitting.length)];
    const { fromRow, toRow } = list[id - 1];
    return { id, from: Math.max(first, fromRow), to: Math.min(last, toRow) };
}

export const rowWithin = (world, index, from, to) => {
    const row = Math.floor(index / world.columns);
    return row >= from && row <= to;
};

// Puts a few curios into the map: most lie on a floor in the open, the rest are set in rock. `spots`
// are cells that scripted layouts keep for them, used half the time when a slice has one.
// `free(index)` rules out the rest.
export function placeFinds(world, random, spots = [], free = () => true) {
    const taken = index => world.find[index] || world.gem[index] || world.folk[index];
    for (const slice of slices(world)) {
        const drawn = drawOne(FINDS, random, slice, world.find);
        if (!drawn) continue;
        const { id, from, to } = drawn;
        const rooms = spots.filter(index => rowWithin(world, index, from, to) && !taken(index));
        const open = [];
        const buried = [];
        for (let row = from; row <= Math.min(to, world.rows - 2); row++) {
            for (let column = 0; column < world.columns; column++) {
                const index = cellIndex(world, column, row);
                if (taken(index) || !free(index)) continue;
                if (onFloor(world, column, row)) open.push(index);
                else if (embeds.has(world.rock[index])) buried.push(index);
            }
        }
        const list = rooms.length && random() < 0.5 ? rooms
            : open.length && (random() < 0.6 || !buried.length) ? open : buried;
        if (list.length) world.find[list[Math.floor(random() * list.length)]] = id;
    }
}
