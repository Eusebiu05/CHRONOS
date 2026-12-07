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

const sentences = (text: string) =>
  text
    .split(/(?<=[.!?])\s+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

const MAX_SENTENCES = 3;

/**
 * Stub for the LLM: answers only from the chapter documentation.
 * The LLM swap keeps this signature and passes `chapter.documentatie` as context.
 */
export async function answer(question: string, chapter: Chapter): Promise<string> {
  const words = tokens(question);
  const all = sentences(chapter.documentatie);

  const ranked = all
    .map((sentence, index) => ({
      sentence,
      index,
      score: words.reduce(
        (sum, word) => sum + (normalize(sentence).includes(word) ? 1 : 0),
        0,
      ),
    }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .slice(0, MAX_SENTENCES)
    .sort((a, b) => a.index - b.index);

  if (ranked.length === 0) return all[0] ?? "";
  return ranked.map((item) => item.sentence).join(" ");
}
