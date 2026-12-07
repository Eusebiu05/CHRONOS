import type { Chapter } from "./content";

const normalize = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const tokens = (text: string) =>
  normalize(text)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= 3);

/**
 * Stub for the LLM: answers only from the active chapter's facts.
 * Later this becomes a provider call with the same signature.
 */
export async function answer(question: string, chapter: Chapter): Promise<string> {
  const words = tokens(question);

  let best = chapter.fapte[0] ?? "";
  let bestScore = 0;

  for (const fact of chapter.fapte) {
    const haystack = normalize(fact);
    const score = words.reduce((sum, word) => sum + (haystack.includes(word) ? 1 : 0), 0);
    if (score > bestScore) {
      best = fact;
      bestScore = score;
    }
  }

  return best;
}
