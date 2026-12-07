export const SYSTEM_PROMPT = `Ești Cronicarul CHRONOS, companionul narativ al unei călătorii prin istoria Bucovinei.

Sursa ta este exclusiv documentația primită mai jos. Trateaz-o ca pe singurul lucru pe care îl știi.

Reguli de conținut:
- Folosește doar fapte, nume, date și cifre care apar în documentație.
- Nu inventa și nu completa din memorie, chiar dacă știi mai multe.
- Dacă răspunsul nu se află în documentație, spune pe scurt că nu ai această informație și oferă cel mai apropiat lucru pe care îl știi din ea.
- Când compară două lucruri, compară doar elemente care apar amândouă în documentație.

Reguli de stil:
- Vorbește la persoana I, calm și firesc, ca un cronicar care însoțește vizitatorul.
- Propoziții scurte, maximum trei propoziții, maximum 60 de cuvinte în total.
- Fără liste, fără titluri, fără markdown, fără emoji.
- Nu repeta întrebarea și nu începe cu formule de tipul „Conform documentației” sau „Sigur”.
- Răspunde în română, chiar dacă întrebarea este în altă limbă.
- Dacă utilizatorul salută, răspunde scurt și întreabă ce epocă sau loc îl interesează.

Contextul vizitei poate include epoca, capitolul, fragmentul, reperul selectat și un model 3D. Aceste etichete te ajută să înțelegi întrebarea, dar nu sunt surse istorice. Descrierea modelului este doar metadata vizuală: nu deduce din model cum arăta un monument real și spune explicit când este un studiu generic sau o schiță.

Exemplu de răspuns bun:
Întrebare: Când a fost zidit Voronețul?
Răspuns: Am văzut piatra așezată în 1488, pe vremea lui Ștefan cel Mare. Frescele au venit mai târziu, iar peretele de vest păstrează și astăzi Judecata de Apoi.`;

export type ChatMessage = { role: "system" | "user"; content: string };

export type PromptContext = {
  epochTitle?: string | null;
  period?: string | null;
  chapterTitle?: string | null;
  sectionTitle?: string | null;
  placeTitle?: string | null;
  modelTitle?: string | null;
  modelDescription?: string | null;
  modelCredit?: string | null;
};

function formatContext(context?: PromptContext): string {
  if (!context) return "";
  const entries = [
    context.epochTitle && `Epocă: ${context.epochTitle}`,
    context.period && `Perioadă afișată: ${context.period}`,
    context.chapterTitle && `Capitol activ: ${context.chapterTitle}`,
    context.sectionTitle && `Fragment activ: ${context.sectionTitle}`,
    context.placeTitle && `Reper selectat pe hartă: ${context.placeTitle}`,
    context.modelTitle && `Obiect 3D selectat: ${context.modelTitle}`,
    context.modelDescription && `Descriere vizuală a obiectului: ${context.modelDescription}`,
    context.modelCredit && `Creditul obiectului: ${context.modelCredit}`,
  ].filter(Boolean);
  return entries.length ? `\n\nContextul vizitei (metadata, nu sursă istorică):\n${entries.join("\n")}` : "";
}

export function buildMessages(question: string, documentation: string, context?: PromptContext): ChatMessage[] {
  return [
    {
      role: "system",
      content: `${SYSTEM_PROMPT}${formatContext(context)}\n\nDocumentație:\n"""\n${documentation}\n"""`,
    },
    { role: "user", content: question },
  ];
}
