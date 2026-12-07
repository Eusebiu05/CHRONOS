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

const STOP_WORDS = new Set([
  "care",
  "este",
  "sunt",
  "fost",
  "fostul",
  "pentru",
  "după",
  "despre",
  "acest",
  "această",
  "aceste",
  "acolo",
  "astfel",
  "foarte",
  "prima",
  "primul",
  "lângă",
  "asupra",
  "între",
  "atunci",
  "avea",
  "avut",
  "unde",
  "când",
  "cumva",
  "toate",
  "totul",
  "mult",
  "mai",
]);

/** Cuvintele pline ale unui text, reduse la radacina de 5 litere. */
const keywords = (text: string): Set<string> =>
  new Set(
    normalize(text)
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length >= 5 && !STOP_WORDS.has(word))
      // radacina comuna: "asediul" si "asediata" se potrivesc
      .map((word) => word.slice(0, 5)),
  );

/**
 * Fragmentul cel mai apropiat de textul rostit: cu cat impart mai multe cuvinte
 * pline, cu atat imaginea lui se potriveste mai bine.
 */
export function findClosestSection<T extends { titlu: string; text: string }>(
  text: string,
  sections: T[],
  minimum = 2,
): T | null {
  const spoken = keywords(text);
  let best: T | null = null;
  let bestScore = 0;

  for (const section of sections) {
    const titleWords = keywords(section.titlu);
    const bodyWords = keywords(section.text);
    let score = 0;
    for (const word of titleWords) {
      if (spoken.has(word)) score += 4;
    }
    for (const word of bodyWords) {
      if (spoken.has(word)) score += 1;
    }
    if (score > bestScore) {
      best = section;
      bestScore = score;
    }
  }

  return bestScore >= minimum ? best : null;
}

/** Cate cuvinte pline au in comun doua texte. */
export function sharedKeywords(a: string, b: string): number {
  const first = keywords(a);
  const second = keywords(b);
  let shared = 0;
  for (const word of first) {
    if (second.has(word)) shared += 1;
  }
  return shared;
}
