// Open space in shapes other than caves and shafts: cracks, chasms, honeycombs of small gaps, thin
// slices and stacks of seams, several with liquid in them. Part of generate.js: all randomness comes
// from world.random. The caller settles the liquids afterwards.
import { EMPTY, FLOOR, ROCK, WATER, cellIndex, isInside } from "./world.js";

// Carves `counts` ({ cracks, chasms, combs, slices, seams }) between two rows, leaving `keep` alone.
// `liquid` is what some of them hold; in the ice, `frozen` bridges chasms and lids their water.
// Returns the cells opened.
export function carveVoids(world, keep, counts, top, bottom, { liquid = WATER, frozen = false } = {}) {
    const opened = [];
    const between = (low, high) => low + Math.floor(world.random() * (high - low + 1));
    const column = () => between(2, world.columns - 3);
    const open = (x, y) => {
        if (x < 1 || x > world.columns - 2 || y < top || y > bottom || !isInside(world, x, y)) return false;
        const index = cellIndex(world, x, y);
        if (keep[index] || world.rock[index] === FLOOR || world.rock[index] === ROCK.obsidian) return false;
        if (world.rock[index] !== EMPTY) opened.push(index);
        world.rock[index] = EMPTY;
        world.crack[index] = 0;
        return true;
    };
    const fill = (cells, kind) => {
        for (const [x, y] of cells) if (open(x, y)) world.fluid[cellIndex(world, x, y)] = kind;
    };
    const repeat = (count = 0, shape) => {
        for (let n = 0; n < count; n++) shape();
    };

    // A long jagged split, one cell wide, stepping aside as it goes down, sometimes with water below.
    repeat(counts.cracks, () => {
        let x = column();
        const length = between(9, 24);
        let y = between(top, Math.max(top, bottom - length));
        const wet = world.random() < 0.4 ? between(2, 5) : 0;
        for (let n = 0; n < length; n++, y++) {
            const cells = [[x, y]];
            if (world.random() < 0.3) cells.push([x += world.random() < 0.5 ? -1 : 1, y]);
            if (n >= length - wet) fill(cells, liquid);
            else for (const [a, b] of cells) open(a, b);
        }
    });

    // A huge gap with ragged walls, a few ledges jutting into it, and often a lake at the bottom.
    repeat(counts.chasms, () => {
        const wide = between(7, 15);
        const tall = between(10, 20);
        const left = between(2, world.columns - 3 - wide);
        const y0 = between(top, Math.max(top, bottom - tall));
        const lake = world.random() < 0.6 ? between(1, 3) : 0;
        const bridge = frozen && world.random() < 0.7 ? between(3, tall - 4) : -1;
        let inset = [1, 1];
        for (let dy = 0; dy < tall; dy++) {
            inset = inset.map(v => Math.max(0, Math.min(3, v + between(-1, 1))));
            const end = dy === 0 || dy === tall - 1 ? 2 : 0;
            const ledge = dy > 2 && dy % 5 === 0 ? (world.random() < 0.5 ? 0 : 1) : -1;
            for (let dx = inset[0] + end; dx < wide - inset[1] - end; dx++) {
                const jut = ledge === 0 ? dx < wide * 0.35 : ledge === 1 ? dx > wide * 0.65 : false;
                if (jut) continue;
                if (dy >= tall - lake) fill([[left + dx, y0 + dy]], liquid);
                else open(left + dx, y0 + dy);
            }
        }
        const lid = tall - lake - 1;
        for (const dy of [bridge, frozen && lake ? lid : -1]) {
            if (dy < 0) continue;
            for (let dx = 0; dx < wide; dx++) {
                const index = cellIndex(world, left + dx, y0 + dy);
                if (world.rock[index] === EMPTY && !world.fluid[index] && !keep[index]) world.rock[index] = ROCK.thinice;
            }
        }
    });

    // A honeycomb of little gaps, one or two cells each, with thin walls between.
    repeat(counts.combs, () => {
        const left = column();
        const y0 = between(top, Math.max(top, bottom - 10));
        const wet = world.random() < 0.3;
        for (let n = between(10, 24); n > 0; n--) {
            const x = left + between(-5, 5);
            const y = y0 + between(0, 9);
            const cells = [[x, y]];
            if (world.random() < 0.5) cells.push(world.random() < 0.5 ? [x + 1, y] : [x, y + 1]);
            if (wet && world.random() < 0.35) fill(cells, liquid);
            else for (const [a, b] of cells) open(a, b);
        }
    });

    // Short upright slices, a few side by side with a wall between each.
    repeat(counts.slices, () => {
        let x = column();
        const y0 = between(top, Math.max(top, bottom - 9));
        for (let n = between(3, 6); n > 0; n--, x += between(2, 3)) {
            const y = y0 + between(-2, 2);
            const length = between(3, 7);
            for (let dy = 0; dy < length; dy++) open(x, y + dy);
        }
    });

    // Thin level seams stacked with a row of rock between: air and liquid by turns.
    repeat(counts.seams, () => {
        const wide = between(8, 18);
        const left = between(2, world.columns - 3 - wide);
        let y = between(top, Math.max(top, bottom - 8));
        for (let n = between(3, 4); n > 0; n--, y += 2) {
            const from = left + between(-2, 2);
            const cells = Array.from({ length: wide }, (_, dx) => [from + dx, y]);
            if (n % 2) fill(cells, liquid);
            else for (const [a, b] of cells) open(a, b);
        }
    });
    return opened;
}
