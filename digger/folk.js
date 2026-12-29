// The people, and others, met underground. Each waits somewhere in the map, talks once when the robot
// comes near, sometimes leaves a present, and is gone. world.folk holds their ids, the position here
// plus one. Saves hold ids: add at the end. Pure logic: hud.js shows the talk.
import { config } from "./config.js";
import { EMPTY, ROCK, cellIndex, isGranular, isInside, isSolid } from "./world.js";
import { stats } from "./robot.js";

const meet = (fromRow, toRow) => (name, icon, mood, lines, gift) => ({ name, icon, mood, lines, gift, fromRow, toRow });
const top = meet(3, 20);
const clay = meet(21, 45);
const stone = meet(46, 85);
const deep = meet(86, 124);

export const FOLK = [
    top("Nigel, a mouse", "🐭", "english", [
        "Oh! Sorry. Didn't see you there.",
        "No, no, my fault. I was standing where you were about to drill.",
        "Sorry.",
        "...Sorry for saying sorry so much."], { money: 10 }),
    top("Doris, retired canary", "🐤", "touching", [
        "Forty years I sang down here, so the lads would know the air was good.",
        "They've all gone up now. I still sing. Habit, I suppose.",
        "You'll listen, won't you? Just the once."], { kit: 1 }),
    top("Colin", "🐛", "funny", [
        "I'm not a worm. I'm a very short snake with excellent posture.",
        "...All right. I'm a worm.",
        "Don't tell my mother."], { money: 12 }),
    top("A polite hedgehog", "🦔", "english", [
        "Lovely weather we're having.",
        "We're sixty feet underground. I can't see any weather.",
        "No. But one must say something, mustn't one?"], { money: 15 }),
    top("Gary, Health & Safety", "👷", "funny", [
        "Have you filled in the form for Drilling Near Hedgehogs?",
        "No? Right. I'll fill one in for you.",
        "Name: robot. Hazard: everything. Signed: me. Off you pop."], { ladder: 1 }),
    top("Little Pip", "👶", "touching", [
        "I made you a drawing. It's you. You're very tall in it.",
        "I gave you arms, so you can hug people.",
        "You can keep the arms."], { money: 5 }),
    top("Brenda's ghost", "👻", "funny", [
        "Woooooo.",
        "...Sorry, was that too much? I've been practising.",
        "Only I did it at my own funeral and nobody noticed."]),
    top("The snail courier", "🐌", "surprising", [
        "Parcel for a robot. Sign here, please.",
        "It was posted in 1932. I've been on my way.",
        "Don't look at me like that. There was a lot of gravel."], { charge: 1 }),
    top("Reginald", "🐸", "english", [
        "I was a prince, you know.",
        "Then a witch turned me into a frog, and frankly it's been a relief.",
        "No more opening village fêtes."], { money: 20 }),
    top("Two ants", "🐜", "funny", [
        "We're unionising.",
        "There are two of us.",
        "That's a hundred percent turnout."]),
    top("Maureen, tea lady", "👵", "touching", [
        "Cup of tea, love? You look like you've been through the wars.",
        "My Harold was a miner. Two sugars, he took.",
        "I still make it with two. Silly, really. Here, you have his."], { hull: 40 }),
    top("Cuthbert, a tourist", "🕵️", "funny", [
        "Excuse me, is this the way to the gift shop?",
        "I've been following the signs since Tuesday.",
        "There are no signs. I see that now."], { money: 30 }),
    top("A very small dragon", "🦎", "surprising", [
        "FEAR ME.",
        "...Well. Fear me a bit.",
        "Fine. Take this gold, just look a little bit frightened."], { money: 40 }),
    top("Old Stanley", "👴", "touching", [
        "I buried my medals down here. Didn't want to look at them.",
        "Funny thing: I came back to make sure they were all right.",
        "They are. So am I, now. Thanks for stopping."], { money: 35 }),

    clay("Kevin", "🦇", "funny", [
        "I'm nocturnal.",
        "Is it night? I can't tell.",
        "I've been asleep since I got here. Possibly a fortnight."], { money: 25 }),
    clay("Professor Shelby", "🐢", "surprising", [
        "What is depth, if not height that has given up?",
        "I've been thinking about that for ninety years.",
        "Do not steal it."], { money: 45 }),
    clay("Janet from Accounts", "👩", "english", [
        "Do you have a receipt for that drill?",
        "Only I can't reimburse anything without a receipt.",
        "...Oh, go on. Petty cash. Don't tell Geoff."], { money: 60 }),
    clay("A goblin with manners", "👺", "english", [
        "I'm supposed to rob you.",
        "But you've wiped your wheels so nicely.",
        "Could I interest you in a ladder instead?"], { ladder: 1 }),
    clay("Clive", "🦀", "surprising", [
        "I've walked sideways for eleven miles to meet you.",
        "I have no idea why.",
        "Do you? ...No. Shame."], { money: 33 }),
    clay("Hester, hedge witch", "🧙", "touching", [
        "Your battery's low. Your heart's fine.",
        "I checked both. Don't be alarmed.",
        "Take this. It's only nettles and duct tape."], { kit: 1 }),
    clay("Sir Brimley, on guard", "💂", "english", [
        "I have been guarding this rock for the Crown since 1815.",
        "Nobody has told me to stop.",
        "Do you suppose the war's over? ...Which one? Ah."], { money: 50 }),
    clay("The echo", "🗣️", "surprising", [
        "HELLO?",
        "...hello?",
        "No, I'm not your echo. I repeat things because I'm lonely.",
        "...lonely."], { money: 30 }),
    clay("Tilly", "🕷️", "touching", [
        "I spin webs that nobody walks into.",
        "It's a very clean web. Very strong.",
        "If you'd break it, just a little, I'd feel useful."], { money: 25 }),
    clay("Dave", "🧟", "funny", [
        "Braaaains.",
        "Sorry, sorry. Old habit. I'm vegan now.",
        "Braaaaassicas."], { kit: 1 }),
    clay("Postman Reg", "📯", "surprising", [
        "Letter for you. From your factory.",
        "\"We miss you. The other robots say hello. Please wipe your feet.\"",
        "They paid the postage, too. Look."], { money: 70 }),
    clay("A badger", "🦡", "english", [
        "This is my third favourite tunnel.",
        "You've put a hole in it.",
        "It's now my first favourite. Ventilation!"], { money: 40 }),
    clay("The miner's daughter", "👧", "touching", [
        "My dad said if I sang down here, he'd hear me.",
        "He retired to Skegness. He's fine.",
        "He just can't hear very well any more. Will you tell him I tried?"], { money: 55 }),

    stone("Barnaby, gas inspector", "👨‍🔬", "funny", [
        "This is all gas shale.",
        "I'm smoking a pipe. It's not lit. It's never lit. I'm not an idiot.",
        "Do you have a light?"], { charge: 1 }),
    stone("Mildred, a moth", "🦋", "touching", [
        "I've never seen the sun.",
        "Is it as nice as your headlamp?",
        "Don't answer. I'd like to keep my opinion."], { money: 60 }),
    stone("The gnome committee", "🧝", "english", [
        "Item one: a robot. All in favour?",
        "Item two: has anyone brought biscuits?",
        "Motion carried. Item one is postponed."], { money: 80 }),
    stone("Keith", "💀", "funny", [
        "I'm not dead. I've just lost a lot of weight.",
        "Very quickly.",
        "Some would say alarmingly."], { money: 66 }),
    stone("Gertrude, librarian", "🦉", "surprising", [
        "SHHHH.",
        "You're in the Silent Section.",
        "Your drill is overdue. By about forty decibels."], { money: 90 }),
    stone("The knitting octopus", "🐙", "touching", [
        "Eight arms, and nobody to knit for.",
        "Here. It's a sleeve. Just the one.",
        "For your drill. So it isn't cold at night."], { hull: 30 }),
    stone("Percy, apologiser", "🙇", "english", [
        "I'm terribly sorry to interrupt your drilling.",
        "I'm also sorry about the rock. It was in your way.",
        "On behalf of geology: apologies."], { money: 75 }),
    stone("Rosalind, a mermaid", "🧜", "surprising", [
        "Wrong cave, isn't it?",
        "I took a left at the Atlantic.",
        "If you find a puddle, I'd be ever so grateful."], { money: 95 }),
    stone("Ines, astronaut", "👩‍🚀", "surprising", [
        "What year is it? ...Oh. Oh dear.",
        "I've dug the wrong way for the Moon.",
        "Keep this. It'll be worth something in 3020."], { money: 150 }),
    stone("Auntie Vi", "🧓", "touching", [
        "You remind me of someone.",
        "He was also very yellow, and didn't say much.",
        "He was a canary. I loved him very much."], { kit: 1 }),
    stone("A grumpy rock", "😒", "funny", [
        "Don't.",
        "I know that look. Everyone wants to drill me.",
        "I'm a rock with FEELINGS, mate."]),
    stone("Lord Ashdown", "🤵", "english", [
        "This is private land, you know.",
        "All of it. Down to the middle of the Earth.",
        "You may pass. Touch nothing. Well, touch a few things."], { money: 120 }),
    stone("A robot like you", "🤖", "touching", [
        "I was the model before you.",
        "They said I had too many feelings.",
        "Go carefully. Go all the way down. I didn't."], { money: 100 }),

    deep("The Devil's intern", "😈", "funny", [
        "Welcome to Hell.",
        "Well, the lobby. The boss is on a break.",
        "Please take a ticket."], { money: 130 }),
    deep("A phoenix chick", "🐥", "surprising", [
        "I've hatched six times today.",
        "Hot rock, you see.",
        "If I burst into flames, don't make a thing of it."], { money: 140 }),
    deep("A retired ogre", "👹", "english", [
        "I used to be fearsome.",
        "Now I do crosswords.",
        "Seven letters, \"deep and unwelcoming\"? ...\"Tuesday\" won't fit."], { money: 200 }),
    deep("Grandad Rex", "🦖", "touching", [
        "Last of my lot, me.",
        "Meteor. Dreadful business.",
        "Sixty-five million years, and you're the first to ask how I've been."], { money: 250 }),
    deep("The obsidian monk", "🧘", "surprising", [
        "I have meditated here since the Tudors.",
        "I have reached the answer.",
        "It is: \"bring a ladder\"."], { ladder: 1 }),
    deep("The genie of the tin", "🧞", "funny", [
        "THREE WISHES!",
        "Terms apply. No extra wishes, no sunlight, no Wi-Fi.",
        "Fine. Have some money."], { money: 300 }),
    deep("Dr Voss, geologist", "👩‍🔬", "english", [
        "Fascinating. Basalt.",
        "I've been saying that for eleven years.",
        "It's still basalt. I'm starting to think it always will be."], { charge: 1 }),
    deep("Little Glow", "🧚", "touching", [
        "I'm the light at the end of the tunnel.",
        "Somebody's got to do it.",
        "I'm only small, but I've never once gone out."], { hull: 100 }),
    deep("The kraken's cousin", "🦑", "surprising", [
        "You're my first visitor since the Jurassic.",
        "I've kept the kettle warm.",
        "Shall we?"], { plateau: 1 }),
    deep("The last man down", "🧔", "touching", [
        "You made it to the bottom.",
        "There's nothing here. Just me and a very good chair.",
        "Sit down a minute. You've earned it."], { money: 500 })
];

export const folkAt = (world, index) => FOLK[world.folk[index] - 1];

const floorUnder = (world, index) => isSolid(world, index + world.columns);

// Puts one of each in the map, on a floor in the open, apart from the others. `spots` are cells that
// scripted layouts keep for them. Where no floor is left free, a niche is dug in plain rock.
export function placeFolk(world, random, spots = [], free = () => true) {
    const placed = [];
    const apart = index => placed.every(other => {
        const dx = Math.abs(index % world.columns - other % world.columns);
        const dy = Math.abs(Math.floor(index / world.columns) - Math.floor(other / world.columns));
        return Math.max(dx, dy) > 3;
    });
    const settle = (id, index) => {
        world.folk[index] = id;
        world.find[index] = 0;
        placed.push(index);
    };
    const dug = [];   // the niches made
    const waiting = FOLK.map((_, n) => n + 1);
    for (const index of spots) {
        const row = Math.floor(index / world.columns);
        const fits = waiting.filter(id => row >= FOLK[id - 1].fromRow - 6 && row <= FOLK[id - 1].toRow + 6);
        if (!fits.length || !apart(index)) continue;
        const id = fits[Math.floor(random() * fits.length)];
        settle(id, index);
        waiting.splice(waiting.indexOf(id), 1);
    }
    for (const id of waiting) {
        const { fromRow, toRow } = FOLK[id - 1];
        const floors = [];
        const rock = [];
        for (let row = fromRow; row <= toRow; row++) {
            for (let column = 1; column < world.columns - 1; column++) {
                const index = cellIndex(world, column, row);
                if (!free(index) || world.folk[index] || world.gem[index]) continue;
                if (world.rock[index] === EMPTY && !world.fluid[index] && floorUnder(world, index)) floors.push(index);
                else if (nicheFits(world, column, row)) rock.push(index);
            }
        }
        const spread = floors.filter(apart);
        const niches = rock.filter(apart);
        const list = spread.length ? spread : niches.length ? niches : floors.length ? floors : rock;
        if (!list.length) continue;
        const index = list[Math.floor(random() * list.length)];
        if (world.rock[index] !== EMPTY) dug.push(index);
        world.rock[index] = EMPTY;
        world.crack[index] = 0;
        settle(id, index);
    }
    return dug;
}

// A one-cell room that opens onto nothing: rock all round, and no fluid to flow into it.
const firm = new Set([ROCK.soil, ROCK.clay, ROCK.sandstone, ROCK.granite, ROCK.basalt,
    ROCK.packed, ROCK.limestone, ROCK.slate]);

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
    return { index: null, line: 0 };
}

export const talking = talk => talk.index !== null;

export function greet(talk, index) {
    talk.index = index;
    talk.line = 0;
}

// Handles a KeyboardEvent.key while someone talks: Enter and Space go on, Escape leaves.
export function talkKey(talk, robot, world, key) {
    if (!talking(talk) || key !== "Enter" && key !== " " && key !== "Escape") return false;
    const last = folkAt(world, talk.index).lines.length - 1;
    if (key === "Escape" || talk.line >= last) {
        farewell(robot, world, talk.index);
        talk.index = null;
    } else {
        talk.line++;
    }
    return true;
}
