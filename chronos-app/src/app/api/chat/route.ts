import { buildMessages } from "@/lib/prompt";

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
        messages: buildMessages(question, documentation),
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
