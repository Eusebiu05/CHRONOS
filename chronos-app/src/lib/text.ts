/** Taie un paragraf in doua, cat mai aproape de mijloc, pe marginea de propozitie. */
export function splitInTwo(text: string): [string, string] {
  const sentences = text.split(/(?<=\.)\s+/).filter(Boolean);
  if (sentences.length < 2) return [text, ""];
  const half = text.length / 2;
  let first = "";
  for (const sentence of sentences) {
    if (first && first.length + sentence.length > half) break;
    first = first ? `${first} ${sentence}` : sentence;
  }
  const rest = text.slice(first.length).trim();
  return rest ? [first, rest] : [text, ""];
}
