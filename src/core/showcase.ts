import type { Showcase } from './themes.ts';

/** Where the showcase mesh sits (a tile index, or -1 for nowhere) and how far its extras show. */
export interface ShowcaseState {
  tile: number;
  strength: number;
}

export function createShowcase(): ShowcaseState {
  return { tile: -1, strength: 0 };
}

/**
 * The smallest clear coat or iridescence the material is ever given. three compiles another
 * shader program when either crosses zero, so they stay just above it (ADR 28).
 */
export const SHOWCASE_FLOOR = 1e-4;

/**
 * Places the showcase from the activation levels alone (ADR 28): on the tile whose level is above
 * one half, at a strength that runs from 0 there to 1 fully awake, smoothed. The levels of any two
 * tiles never add up to more than 1 (one rises as fast as the others fall), so at most one tile
 * qualifies, and the showcase only ever changes tile at strength 0.
 */
export function placeShowcase(out: ShowcaseState, levels: Float32Array): void {
  out.tile = -1;
  out.strength = 0;
  for (let i = 0; i < levels.length; i++) {
    const level = levels[i]!;
    if (level <= 0.5) continue;
    const t = level * 2 - 1;
    out.tile = i;
    out.strength = t * t * (3 - 2 * t);
    return;
  }
}

/** A clear coat or iridescence value at a strength, never below `SHOWCASE_FLOOR`. */
export function showcaseValue(value: number, strength: number): number {
  return Math.max(SHOWCASE_FLOOR, value * strength);
}

/**
 * The phase the showcase draws its tile with (0 solid, 1 liquid, 2 gas, `core/temperature.ts`):
 * a `liquid` showcase pulls a solid tile toward liquid, so its top ripples. A tile the temperature
 * lens has already melted or boiled keeps its phase.
 */
export function showcasePhase(phase: number, show: Showcase, strength: number): number {
  return phase < 1 ? phase + (1 - phase) * show.liquid * strength : phase;
}
