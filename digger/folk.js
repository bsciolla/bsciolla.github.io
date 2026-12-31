// The people, and others, met underground. A few of them, drawn by lot, wait in each map. Each talks
// once when the robot comes near, sometimes leaves a present, and is gone. world.folk holds their ids, the position here
// plus one. Saves hold ids: add at the end. Pure logic: hud.js shows the talk.
import { config } from "./config.js";
import { EMPTY, PLAIN, ROCK, cellIndex, isGranular, isInside, isSolid } from "./world.js";
import { placeTeleporter, stats } from "./robot.js";
import { drawOne, rowWithin, slices } from "./finds.js";

const meet = (fromRow, toRow) => (name, icon, mood, lines, gift) => ({ name, icon, mood, lines, gift, fromRow, toRow });
const top = meet(3, 40);
const clay = meet(41, 90);
const stone = meet(91, 170);
const deep = meet(171, 574);

export const FOLK = [
    top("Nigel, a mouse", "🐭", "english", [
        "Oh! Sorry. Didn't see you there.",
        "My fault entirely. I was standing where you were about to drill.",
        "Do take this. For nearly killing me."], { money: 10 }),
    top("Doris, retired canary", "🐤", "touching", [
        "Forty years I sang down here, so the lads knew the air was good.",
        "Never a thank you. They just didn't die, which is the same thing.",
        "I still do the six o'clock. Stay for it?"], { kit: 1 }),
    top("Colin", "🐛", "funny", [
        "I'm not a worm. I'm a very short snake with excellent posture.",
        "Mum's a worm. Dad's a worm. It skipped a generation."], { money: 12 }),
    top("A polite hedgehog", "🦔", "english", [
        "Lovely weather we're having.",
        "I haven't been up since March, of course. But one must start somewhere.",
        "Nice again, I expect. Or not."], { money: 15 }),
    top("Gary, Health & Safety", "👷", "funny", [
        "Stop. Has this hole had a risk assessment?",
        "Risk: hole. Likelihood: you're in it. Severity: we'll see.",
        "Take a ladder. The ladder is also a risk."], { ladder: 1 }),
    top("Little Pip", "👶", "touching", [
        "I drew you. You're very tall in it, because you are.",
        "You haven't got arms, so I did you two.",
        "They're for hugging. For when you find someone."], { money: 5 }),
    top("Brenda's ghost", "👻", "funny", [
        "Woooooo.",
        "...No? I only died on Thursday. I'm still on the leaflet.",
        "\"Pass through something\", it says. I got stuck in a wardrobe."]),
    top("The snail courier", "🐌", "surprising", [
        "Parcel for a robot. Sign here.",
        "Posted 1932. Don't. I know. There was gravel.",
        "It says URGENT, which I felt was a bit personal."], { charge: 1 }),
    top("Reginald", "🐸", "english", [
        "I was a prince, you know.",
        "A witch made me a frog. Bliss. Nobody asks a frog to open a leisure centre.",
        "If a princess asks, I was never here."], { money: 20 }),
    top("Two ants", "🐜", "funny", [
        "We're unionising.",
        "Two of us. Full turnout. The vote was one all.",
        "Talks are going badly."]),
    top("Maureen, tea lady", "👵", "touching", [
        "Cup of tea, love? You look like you've been through the wars.",
        "My Harold was a miner. Two sugars. I still put two in, and nobody to drink it.",
        "Go on. You have his."], { hull: 40 }),
    top("Cuthbert, a tourist", "🕵️", "funny", [
        "Excuse me, is this the gift shop?",
        "The brochure said \"a hidden gem\". I've been looking since Tuesday.",
        "Here. Best guide I've had. Also the only."], { money: 30 }),
    top("A very small dragon", "🦎", "surprising", [
        "FEAR ME.",
        "...A bit. Fear me a bit.",
        "Look, I'll pay. Just back away slowly, and tell people."], { money: 40 }),
    top("Old Stanley", "👴", "touching", [
        "I buried my medals down here. Didn't want them in the house.",
        "Came to check on them. Daft. They're medals. They're fine.",
        "Turns out I was checking on me. Also fine. Thanks for stopping."], { money: 35 }),

    clay("Kevin", "🦇", "funny", [
        "I'm nocturnal.",
        "Down here, that's a full-time job.",
        "Is that a headlamp? Is it morning? Oh, thank God."], { money: 25 }),
    clay("Professor Shelby", "🐢", "surprising", [
        "What is depth, if not height that has given up?",
        "I have been working on that for ninety years.",
        "The second sentence is coming along."], { money: 45 }),
    clay("Janet from Accounts", "👩", "english", [
        "Do you have a receipt for that drill?",
        "And for the hole? Someone must sign off the hole.",
        "...Oh, go on. \"Sundries\". Don't tell Geoff."], { money: 60 }),
    clay("A goblin with manners", "👺", "english", [
        "I'm meant to rob you. Would now suit?",
        "Only you've wiped your wheels, which rather spoils it.",
        "Have a ladder. I robbed someone for it earlier."], { ladder: 1 }),
    clay("Clive", "🦀", "surprising", [
        "I've walked sideways for eleven miles to meet you.",
        "Well, to meet something. I can't see where I'm going.",
        "You'll do."], { money: 33 }),
    clay("Hester, hedge witch", "🧙", "touching", [
        "Your battery's low. Your heart's fine.",
        "I checked both. People only lie about one.",
        "Take this. Nettles and duct tape. Mends most things, bar grief."], { kit: 1 }),
    clay("Sir Brimley, on guard", "💂", "english", [
        "I have guarded this rock for the Crown since 1815.",
        "Nobody has attacked it. I count that a win.",
        "Is the war over? ...Which one. Ah."], { money: 50 }),
    clay("The echo", "🗣️", "surprising", [
        "HELLO?",
        "...hello?",
        "I'm not your echo. I'm somebody else's. They left without me.",
        "...without me."], { money: 30 }),
    clay("Tilly", "🕷️", "touching", [
        "I spin webs nobody walks into. No flies down here.",
        "It's a good web. I've had time.",
        "Would you break a corner? I'd like something to mend."], { money: 25 }),
    clay("Dave", "🧟", "funny", [
        "Braaaains.",
        "Sorry. Force of habit. I'm vegan now.",
        "Braaaaassicas."], { kit: 1 }),
    clay("Postman Reg", "📯", "surprising", [
        "Letter for you. From the factory.",
        "\"We miss you. Unit 7 has your bay now. It isn't the same. Wipe your feet.\"",
        "Back pay enclosed. Sixty years late. That's the post."], { money: 70 }),
    clay("A badger", "🦡", "english", [
        "This is my third favourite tunnel.",
        "You've put a hole in it.",
        "...Second favourite. It wanted a window."], { money: 40 }),
    clay("The miner's daughter", "👧", "touching", [
        "Dad said if I sang down here, he'd hear me anywhere.",
        "He's in Skegness. He's fine. He just doesn't pick up.",
        "If you get to the top, ring him? Say it's about the singing."], { money: 55 }),

    stone("Barnaby, gas inspector", "👨‍🔬", "funny", [
        "This is all gas shale. One spark and we're a crater.",
        "The pipe? Never lit. Thirty years. I'm not an idiot.",
        "...You haven't got a light, have you?"], { charge: 1 }),
    stone("Mildred, a moth", "🦋", "touching", [
        "I've never seen the sun.",
        "Is it as nice as your headlamp?",
        "Don't tell me. I've just decided it isn't."], { money: 60 }),
    stone("The gnome committee", "🧝", "english", [
        "Item one: a robot in the wall. All in favour?",
        "Item two: biscuits. Feelings run high on biscuits.",
        "Item one deferred. Minuted: we never saw you."], { money: 80 }),
    stone("Keith", "💀", "funny", [
        "I'm not dead. I've lost weight.",
        "All of it, admittedly.",
        "The doctor said \"lose a few pounds\". I'm competitive."], { money: 66 }),
    stone("Gertrude, librarian", "🦉", "surprising", [
        "SHHHH.",
        "This is a library. You've drilled through Geology. Apt, I grant you.",
        "Kindly do it in Periodicals."], { money: 90 }),
    stone("The knitting octopus", "🐙", "touching", [
        "Eight arms, and nobody to knit for.",
        "So I made you a sleeve. Just the one. I didn't like to guess.",
        "For the drill. So it isn't cold at night."], { hull: 30 }),
    stone("Percy, apologiser", "🙇", "english", [
        "So sorry to interrupt your drilling.",
        "And about the rock. Three hundred million years in everyone's way, and not a word.",
        "On behalf of geology: apologies."], { money: 75 }),
    stone("Rosalind, a mermaid", "🧜", "surprising", [
        "Don't say it. I know it's a cave.",
        "I followed a whelk. Never follow a whelk.",
        "If you pass a puddle, say I'm coming."], { money: 95 }),
    stone("Ines, astronaut", "👩‍🚀", "surprising", [
        "Mission control, I have reached the... oh.",
        "Which way up was the rocket? No, don't tell me.",
        "Take this. Moon rock. Well. Rock."], { money: 150 }),
    stone("Auntie Vi", "🧓", "touching", [
        "You remind me of someone.",
        "Yellow. Quiet. First to notice when something was wrong.",
        "A canary. Best friend I had. Mind how you go."], { kit: 1 }),
    stone("A grumpy rock", "😒", "funny", [
        "Don't.",
        "Four hundred million years, no visitors. Then one comes with a drill.",
        "Go round. Nobody ever thinks of round."]),
    stone("Lord Ashdown", "🤵", "english", [
        "This is private land.",
        "All of it. Down to the middle of the Earth, where it meets Lord Pemberton's.",
        "You may pass. Touch nothing. Well. Not much."], { money: 120 }),
    stone("A robot like you", "🤖", "touching", [
        "I was the model before you.",
        "They said I stopped too often. To look at things.",
        "Go all the way down. But do stop. They were wrong."], { money: 100 }),

    deep("The Devil's intern", "😈", "funny", [
        "Welcome to Hell.",
        "Well, reception. He's in a meeting. It's all meetings. That was the clue.",
        "Take a ticket."], { money: 130 }),
    deep("A phoenix chick", "🐥", "surprising", [
        "I've hatched six times today.",
        "Hot rock. I get comfy, then I'm an egg again.",
        "If I go up, carry on. I'll catch the end next time."], { money: 140 }),
    deep("A retired ogre", "👹", "english", [
        "I used to be fearsome.",
        "Now it's crosswords. Seven letters, \"deep and unwelcoming\".",
        "I've put \"Tuesday\". Wrong, but I stand by it."], { money: 200 }),
    deep("Grandad Rex", "🦖", "touching", [
        "Last of my lot, me.",
        "Meteor. I don't like to go on about it.",
        "Sixty-five million years, and you're the first to stop."], { money: 250 }),
    deep("The obsidian monk", "🧘", "surprising", [
        "I have sat in silence since the Tudors.",
        "At last I have the answer.",
        "It is: \"bring a ladder\". I'd hoped for more, too."], { ladder: 1 }),
    deep("The genie of the tin", "🧞", "funny", [
        "THREE WISHES!",
        "No love, no extra wishes, nothing needing planning permission.",
        "Look, just take the money. Everyone does."], { money: 300 }),
    deep("Dr Voss, geologist", "👩‍🔬", "english", [
        "Fascinating. Rock.",
        "My first field note, eleven years ago. Also my latest.",
        "The committee wants \"more\". There isn't more. It's rock."], { charge: 1 }),
    deep("Little Glow", "🧚", "touching", [
        "I'm the light at the end of the tunnel.",
        "Most people turn back before they see me.",
        "I'm only small, but I've never once gone out."], { hull: 100 }),
    deep("The kraken's cousin", "🦑", "surprising", [
        "My first visitor since the Jurassic.",
        "I've kept the kettle on. The tea will be strong.",
        "Sit anywhere. Not there. That's me."], { plateau: 1 }),
    deep("The last man down", "🧔", "touching", [
        "So you made it to the bottom.",
        "There's nothing here. I checked. Just me and a very good chair.",
        "Sit down a minute. That's all the bottom is for."], { money: 500 })
];

export const folkAt = (world, index) => FOLK[world.folk[index] - 1];

const floorUnder = (world, index) => isSolid(world, index + world.columns);

// Puts a few of them in the map, each on a floor in the open. `spots` are cells that scripted layouts
// keep for them, used half the time when a slice has one. Where no floor is free, a niche is dug in
// plain rock; returns the niches.
export function placeFolk(world, random, spots = [], free = () => true) {
    const dug = [];
    for (const slice of slices(world)) {
        const drawn = drawOne(FOLK, random, slice, world.folk);
        if (!drawn) continue;
        const { id, from, to } = drawn;
        const rooms = spots.filter(index => rowWithin(world, index, from, to));
        const floors = [];
        const niches = [];
        for (let row = from; row <= to; row++) {
            for (let column = 1; column < world.columns - 1; column++) {
                const index = cellIndex(world, column, row);
                if (!free(index) || world.gem[index]) continue;
                if (world.rock[index] === EMPTY && !world.fluid[index] && floorUnder(world, index)) floors.push(index);
                else if (nicheFits(world, column, row)) niches.push(index);
            }
        }
        const list = rooms.length && random() < 0.5 ? rooms : floors.length ? floors : niches;
        if (!list.length) continue;
        const index = list[Math.floor(random() * list.length)];
        if (world.rock[index] !== EMPTY) dug.push(index);
        world.rock[index] = EMPTY;
        world.crack[index] = 0;
        world.folk[index] = id;
        world.find[index] = 0;
    }
    return dug;
}

// A one-cell room that opens onto nothing: rock all round, and no fluid to flow into it.
const firm = PLAIN;

function nicheFits(world, column, row) {
    for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
            if (!isInside(world, column + dx, row + dy)) return false;
            const index = cellIndex(world, column + dx, row + dy);
            if (!firm.has(world.rock[index])) return false;
        }
    }
    return true;
}

// The cell of someone close enough to start talking: beside, above or below, in the open.
export function folkNear(world, robot) {
    for (let dy = 0; dy >= -1; dy--) {
        for (const dx of [0, -1, 1]) {
            const column = robot.column + dx;
            const row = robot.row + dy;
            if (!isInside(world, column, row)) continue;
            const index = cellIndex(world, column, row);
            // Not through the corner of two walls.
            const walled = dx && dy && isSolid(world, cellIndex(world, column, robot.row))
                && isSolid(world, cellIndex(world, robot.column, row));
            if (world.folk[index] && !walled && !isSolid(world, index)) return index;
        }
    }
    return null;
}

// Something has left `index`: whoever, or whatever curio, was in it or over it comes down.
export function settle(world, index) {
    const free = at => at < world.folk.length && world.rock[at] === EMPTY && !isGranular(world.fluid[at])
        && !world.folk[at] && !world.find[at];
    for (const start of [index, index - world.columns]) {
        for (const grid of [world.folk, world.find]) {
            let at = start;
            if (at < 0 || !grid[at] || isSolid(world, at)) continue;
            while (free(at + world.columns)) {
                grid[at + world.columns] = grid[at];
                grid[at] = 0;
                at += world.columns;
            }
        }
    }
}

// The present, as words; "" when there is none or the robot has no room for it.
export function giftWords(gift) {
    if (!gift) return "";
    const [kind, amount] = Object.entries(gift)[0];
    if (kind === "money") return `+${amount} money`;
    if (kind === "hull") return `+${amount} hull`;
    return `+${amount} ${kind === "kit" ? "repair kit" : kind}`;
}

// The talk is over: the present is handed over and they are gone.
export function farewell(robot, world, index) {
    const id = world.folk[index];
    if (!id) return;
    const { gift } = FOLK[id - 1];
    world.folk[index] = 0;
    robot.met.push(id);
    if (!gift) return;
    const [kind, amount] = Object.entries(gift)[0];
    if (kind === "money") robot.money += amount;
    else if (kind === "hull") robot.hull = Math.min(stats(robot).maxHull, robot.hull + amount);
    else robot.items[kind] = Math.min(config.items[kind].max, robot.items[kind] + amount);
}

// The talk on screen: whom, and how far through.
export function createTalk() {
    // Or a curio being looked at, by id, or the question whether to do away with a teleporter.
    return { index: null, line: 0, find: null, replace: false };
}

export const talking = talk => talk.index !== null || talk.find !== null || talk.replace;

export function greet(talk, index) {
    talk.index = index;
    talk.line = 0;
}

export function askReplace(talk) {
    talk.replace = true;
}

export function showFind(talk, id) {
    talk.find = id;
}

// Handles a KeyboardEvent.key while someone talks: Enter and Space go on, Escape leaves.
export function talkKey(talk, robot, world, key) {
    // Only Y says yes: anything that would turn a page says no.
    if (talk.replace) {
        const yes = key.toLowerCase() === "y";
        if (!yes && !["n", "Enter", " ", "Escape"].includes(key === "N" ? "n" : key)) return false;
        talk.replace = false;
        if (yes) placeTeleporter(robot, world, true);
        return true;
    }
    if (!talking(talk) || key !== "Enter" && key !== " " && key !== "Escape") return false;
    if (talk.find !== null) {
        talk.find = null;
        return true;
    }
    const last = folkAt(world, talk.index).lines.length - 1;
    if (key === "Escape" || talk.line >= last) {
        farewell(robot, world, talk.index);
        talk.index = null;
    } else {
        talk.line++;
    }
    return true;
}
