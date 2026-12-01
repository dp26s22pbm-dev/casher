/** Which ambient store sounds to play, and when. Pure functions so the timing rules can be tested without a browser. */

export type SfxEvent = "door" | "register" | "door-then-register";

export const MIN_WAIT_MS = 15_000;
export const MAX_WAIT_MS = 60_000;
/** Pause between the drawer opening and closing: a customer paying. */
export const REGISTER_MIN_GAP_MS = 2_000;
export const REGISTER_MAX_GAP_MS = 6_000;
/** Pause between the door chime and the register when they are chained: the customer walks to the counter. */
export const WALK_MIN_GAP_MS = 5_000;
export const WALK_MAX_GAP_MS = 15_000;
export const DOOR_VARIANTS = 3;

const between = (rand: () => number, min: number, max: number) => min + rand() * (max - min);

/** How long to wait before the next event. */
export function nextWait(rand: () => number = Math.random): number {
  return Math.round(between(rand, MIN_WAIT_MS, MAX_WAIT_MS));
}

/** Picks the next event: door 40%, register 30%, door then register 30%. Never the same event twice in a row. */
export function nextEvent(last: SfxEvent | null, rand: () => number = Math.random): SfxEvent {
  const table: [SfxEvent, number][] = [
    ["door", 0.4],
    ["register", 0.3],
    ["door-then-register", 0.3],
  ];
  const pool = table.filter(([e]) => e !== last);
  const total = pool.reduce((sum, [, w]) => sum + w, 0);
  let roll = rand() * total;
  for (const [event, weight] of pool) {
    roll -= weight;
    if (roll < 0) return event;
  }
  return pool[pool.length - 1][0];
}

/** A door chime variant, never the one played last. */
export function nextDoorVariant(last: number | null, rand: () => number = Math.random): number {
  const options = Array.from({ length: DOOR_VARIANTS }, (_, i) => i).filter((i) => i !== last);
  return options[Math.min(options.length - 1, Math.floor(rand() * options.length))];
}

export const registerGap = (rand: () => number = Math.random) =>
  Math.round(between(rand, REGISTER_MIN_GAP_MS, REGISTER_MAX_GAP_MS));

export const walkGap = (rand: () => number = Math.random) =>
  Math.round(between(rand, WALK_MIN_GAP_MS, WALK_MAX_GAP_MS));
