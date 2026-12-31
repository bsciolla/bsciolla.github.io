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
    top("Left sock", "🧦", 15, "The other one isn't here either."),
    top("Teaspoon of destiny", "🥄", 18, "Destined, it turns out, for a drawer."),
    top("Button off a very important coat", "🔘", 16, "A general is holding his coat shut by hand."),
    top("Dog's retirement fund", "🦴", 22, "Buried with care. Forgotten at once."),
    top("World's Okayest Miner mug", "☕", 25, "There was one nominee."),
    top("Key to nothing in particular", "🔑", 20, "It fits. That's the unsettling part."),
    top("Loaded die", "🎲", 24, "Rolls a seven. Every time."),
    top("Bear with one eye", "🧸", 30, "He has seen things. About half of them."),
    top("Undelivered postcard", "📮", 28, "\"Wish you were here.\" An odd thing to wish."),
    top("Single wellington", "👢", 18, "Still damp. It has been sixty years."),
    top("Balloon, surprisingly intact", "🎈", 35, "Not a mark on it. Don't ask."),
    top("Candle stub", "🕯️", 17, "Someone's last bright idea."),
    top("Ball lost in 1974", "⚽", 32, "\"Can we have our ball back?\" No."),
    top("Paperclip, bent with ambition", "📎", 15, "Nearly a sword. Not quite a paperclip."),

    clay("Pager, still waiting", "📟", 45, "One message: \"call mum\". Do."),
    clay("CD of whale songs", "💿", 48, "Track 4 is one whale complaining."),
    clay("Clock stopped at tea time", "🕰️", 70, "Right twice a day. Both times, tea."),
    clay("Fossil biscuit", "🍪", 42, "Jurassic. Still wouldn't survive a dunk."),
    clay("Unattractive magnet", "🧲", 55, "It says it prefers to be alone."),
    clay("Dented trumpet", "🎺", 75, "The neighbours made that dent."),
    clay("IOU from a dwarf", "📜", 60, "\"I owe you one mountain.\" Unsigned."),
    clay("Compass that points to snacks", "🧭", 80, "Useless for north. Superb at lunch."),
    clay("Found reading glasses", "👓", 50, "Lost for years. Nobody looked down here."),
    clay("Top hat, crushed but proud", "🎩", 85, "A flat cap now. It won't discuss it."),
    clay("Vase, Ming-ish", "🏺", 90, "Stamped: \"Made in Ming\"."),
    clay("Portrait of a stranger", "🖼️", 65, "The eyes follow you. The rest can't."),
    clay("Diary of a nervous worm", "📕", 58, "\"Tuesday: drilling, closer. Wednesday:\""),

    stone("Crown from a school play", "👑", 100, "Third King. He forgot the myrrh."),
    stone("Telescope. Underground. Why?", "🔭", 120, "Shows a rock in great detail."),
    stone("Violin with one string", "🎻", 130, "One string, and it's out of tune."),
    stone("Dragon's wisdom tooth", "🦷", 160, "They never found all of the dentist."),
    stone("Glass eye of protection", "🧿", 140, "Wards off evil. Not burial, though."),
    stone("Urn marked DO NOT SHAKE", "⚱️", 150, "Something inside said \"oi\"."),
    stone("Shell, a long way from the sea", "🐚", 110, "Listen: the sea, asking where it went."),
    stone("Ring engraved \"sorry\"", "💍", 190, "It was thrown a long way."),
    stone("Theatre mask, still dramatic", "🎭", 135, "Comedy got out while it could."),
    stone("Radio with the shipping forecast", "📻", 170, "\"Dogger: rock, occasionally moderate.\""),
    stone("Conker of legend", "🌰", 105, "Vinegar. Nobody could prove it."),
    stone("Very small stone head", "🗿", 180, "Big ideas. Small rock."),
    stone("Crystal ball, cloudy", "🔮", 200, "It saw you coming. Nobody believed it."),

    deep("Trophy: Best Dig, 1897", "🏆", 240, "The badger still says he was robbed."),
    deep("Pocket dinosaur", "🦕", 320, "Not extinct. Just very quiet about it."),
    deep("Visitor's library card", "👽", 350, "Overdue since 1962. The fine is a planet."),
    deep("Hourglass running upwards", "⏳", 300, "You've had it a minute. Or you're about to."),
    deep("Toy saucer, warm to the touch", "🛸", 380, "A toy. Ignore the tiny knocking."),
    deep("Porcelain dragon, napping", "🐉", 400, "Fragile. Do not wake. Related facts."),
    deep("Horn of mild summoning", "📯", 260, "Someone turns up within the week, sighing."),
    deep("Present addressed to you", "🎁", 420, "The tag: \"Knew you'd get this far.\""),
    deep("Chunk of somebody's comet", "☄️", 450, "Note attached: \"Do NOT move.\""),
    deep("The Golden Teaspoon", "💛", 600, "All other teaspoons are measured against it.")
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
    const screen = config.generation.screenCells;   // whatever the view of whoever plays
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
