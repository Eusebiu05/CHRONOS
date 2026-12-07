export type DatedPoi = { an: number };

export const MIN_YEAR = 1380;
export const MAX_YEAR = 1600;

/** Places that already existed in the selected year. */
export function poisUpToYear<T extends DatedPoi>(puncte: T[], year: number): T[] {
  return puncte.filter((poi) => poi.an <= year);
}
