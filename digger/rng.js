import { config } from "./config.js";

// Small seeded generator (mulberry32): the same seed always gives the same numbers, in [0, 1).
export function createRng(seed) {
    let state = seed >>> 0;
    return function () {
        state = (state + 0x6D2B79F5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

export function poisson(lambda, random) {
    const limit = Math.exp(-lambda);
    let count = 0;
    let product = random();
    while (product > limit) {
        count++;
        product *= random();
    }
    return count;
}

// Hits needed to break a rock of hardness lambda: at least one, never more than the cap.
export function rollHits(lambda, random) {
    return Math.min(Math.max(poisson(lambda, random), 1), config.maxHitsFactor * lambda);
}
