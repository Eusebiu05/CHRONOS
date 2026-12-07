export type DatedPoi = { an: number; titlu?: string };

export const MIN_YEAR = 1380;
export const MAX_YEAR = 1600;

/** Places that already existed in the selected year. */
export function poisUpToYear<T extends DatedPoi>(puncte: T[], year: number): T[] {
  return puncte.filter((poi) => poi.an <= year);
}

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const keyOf = (titlu: string) => normalize(titlu).replace(/^manastirea\s+/, "");

/** Place whose name appears first in the text, longest name on a tie. */
export function findMentionedPoi<T extends { titlu: string }>(
  text: string,
  puncte: T[],
): T | null {
  const haystack = normalize(text);
  let best: T | null = null;
  let bestIndex = Number.POSITIVE_INFINITY;
  let bestLength = 0;

  for (const poi of puncte) {
    const key = keyOf(poi.titlu);
    const index = haystack.indexOf(key);
    if (index === -1) continue;
    if (index < bestIndex || (index === bestIndex && key.length > bestLength)) {
      best = poi;
      bestIndex = index;
      bestLength = key.length;
    }
  }

  return best;
}
