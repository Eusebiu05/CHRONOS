import type { Chapter } from "./content";
import type { AnswerContext } from "./experience";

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

/** Offline fallback: picks documentation sentences that match the question. */
export function extractAnswer(question: string, chapter: Chapter): string {
  const normalizedQuestion = normalize(question);
  const namedSection = chapter.sectiuni.find((section) =>
    normalizedQuestion.includes(normalize(section.titlu)),
  );
  if (namedSection)
    return sentences(namedSection.text).slice(0, MAX_SENTENCES).join(" ");
  const ignored = new Set([
    "spune",
    "despre",
    "este",
    "sunt",
    "care",
    "cand",
    "cum",
    "cine",
    "fost",
    "pentru",
    "ceva",
    "poti",
    "mai",
    "din",
  ]);
  const words = tokens(question).filter((word) => !ignored.has(word));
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

  if (ranked.length === 0)
    return "Nu am găsit informații despre această întrebare în capitolul curent. Alege unul dintre subiectele sugerate sau explorează un alt capitol.";
  return ranked.map((item) => item.sentence).join(" ");
}

export type AnswerResult = {
  text: string;
  source: "model" | "extractive";
};

function extractContextualAnswer(
  question: string,
  chapter: Chapter,
  context?: AnswerContext,
): string {
  const asksAboutModel = /\b(model|3d|vizual|arata|reprezinta)\b/i.test(normalize(question));
  if (asksAboutModel && context?.modelTitle && context.modelDescription) {
    return `${context.modelTitle}: ${context.modelDescription}${context.modelCredit ? ` Credit: ${context.modelCredit}` : ""}`;
  }

  const documentationAnswer = extractAnswer(question, chapter);
  const asksAboutPlace = /\b(reper|loc|hart[ai])\b/i.test(normalize(question));
  if (asksAboutPlace && context?.placeTitle) {
    return `Reper selectat: ${context.placeTitle}. ${documentationAnswer}`;
  }
  return documentationAnswer;
}

/**
 * Answers from the chapter documentation: the model when it is running,
 * the extractive fallback when it is not.
 */
export async function answer(
  question: string,
  chapter: Chapter,
  context?: AnswerContext,
): Promise<AnswerResult> {
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      signal: AbortSignal.timeout(8000),
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ question, documentation: chapter.documentatie, context }),
    });
    if (!response.ok) throw new Error(`chat ${response.status}`);
    const data = (await response.json()) as { answer?: string; source?: string };
    const text = data.answer?.trim() ?? "";
    if (!text) throw new Error("empty answer");
    return { text, source: data.source === "model" ? "model" : "extractive" };
  } catch {
    return { text: extractContextualAnswer(question, chapter, context), source: "extractive" };
  }
}
