import { buildMessages } from "@/lib/prompt";

const baseUrl = (process.env.LLM_BASE_URL ?? "http://127.0.0.1:8080/v1").replace(/\/+$/, "");
const model = process.env.LLM_MODEL ?? "qwen2.5-1.5b-instruct-q4_k_m";

export async function POST(request: Request) {
  let body: { question?: unknown; documentation?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }

  const question = typeof body.question === "string" ? body.question.trim() : "";
  const documentation = typeof body.documentation === "string" ? body.documentation : "";
  if (!question) return Response.json({ error: "missing question" }, { status: 400 });

  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: AbortSignal.timeout(60000),
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 140,
        messages: buildMessages(question, documentation),
      }),
    });

    if (!response.ok) throw new Error(`llm ${response.status}`);

    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const answer = data.choices?.[0]?.message?.content?.trim() ?? "";
    if (!answer) throw new Error("empty answer");

    return Response.json({ answer });
  } catch {
    return Response.json({ error: "model unavailable" }, { status: 502 });
  }
}
