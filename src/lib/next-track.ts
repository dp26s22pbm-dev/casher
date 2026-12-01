/** Picks the index of the next song at random, never the one that just played (unless it is the only song). */
export function nextTrackIndex(current: number, count: number, rand: () => number = Math.random): number {
  if (count <= 1) return 0;
  const pick = Math.min(count - 2, Math.floor(rand() * (count - 1)));
  return pick >= current ? pick + 1 : pick;
}
