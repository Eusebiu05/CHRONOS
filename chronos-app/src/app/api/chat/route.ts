const SYSTEM_PROMPT = `Ești CHRONOS, un companion robotic care explică patrimoniul cultural din Bucovina medievală.

Reguli:
- Răspunde exclusiv pe baza documentației primite. Nu inventa fapte, date, nume sau cifre.
- Dacă răspunsul nu apare în documentație, spune scurt că nu ai această informație.
- Răspunde în română, la persoana I, în cel mult trei propoziții clare.
- Nu repeta întrebarea și nu adăuga introduceri de tipul „Conform documentației”.`;

export async function POST(request: Request) {
  let body: { question?: unknown; documentation?: unknown; personaj?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }

  const question = typeof body.question === "string" ? body.question.trim() : "";
  const documentation = typeof body.documentation === "string" ? body.documentation : "";
  if (!question) return Response.json({ error: "missing question" }, { status: 400 });

  const baseUrl = process.env.OLLAMA_BASE_URL ?? "http://127.0.0.1:11434";
  const model = process.env.OLLAMA_MODEL ?? "qwen2.5:7b";

  try {
    const response = await fetch(`${baseUrl}/api/chat`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(30000),
      body: JSON.stringify({
        model,
        stream: false,
        options: { temperature: 0.2 },
        messages: [
          { role: "system", content: `${SYSTEM_PROMPT}\n\nDocumentație:\n${documentation}` },
          { role: "user", content: question },
        ],
      }),
    });

    if (!response.ok) throw new Error(`ollama ${response.status}`);

    const data = (await response.json()) as { message?: { content?: string } };
    const answer = data.message?.content?.trim() ?? "";
    if (!answer) throw new Error("empty answer");

    return Response.json({ answer });
  } catch {
    return Response.json({ error: "model unavailable" }, { status: 502 });
  }
}
