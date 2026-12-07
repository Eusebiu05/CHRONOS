import { buildMessages, type PromptContext } from "@/lib/prompt";

type Provider = { baseUrl: string; model: string; apiKey?: string };

const localModel = process.env.LLM_MODEL ?? "qwen2.5-3b-instruct-q4_k_m";

function providers(): Provider[] {
  const list: Provider[] = [];

  if (process.env.LLM_BASE_URL) {
    list.push({
      baseUrl: process.env.LLM_BASE_URL.replace(/\/+$/, ""),
      model: localModel,
      apiKey: process.env.LLM_API_KEY,
    });
  }

  list.push({ baseUrl: "http://127.0.0.1:8080/v1", model: "qwen2.5-3b-instruct-q4_k_m" });
  return list;
}

function promptContext(input: unknown): PromptContext | undefined {
  if (typeof input !== "object" || input === null || Array.isArray(input)) return undefined;
  const value = input as Record<string, unknown>;
  const fields: (keyof PromptContext)[] = ["epochTitle", "period", "chapterTitle", "sectionTitle", "placeTitle", "modelTitle", "modelDescription", "modelCredit"];
  const result: PromptContext = {};
  for (const field of fields) {
    const raw = value[field];
    if (typeof raw === "string") result[field] = raw.slice(0, field === "modelDescription" || field === "modelCredit" ? 400 : 120);
  }
  return result;
}

async function ask(provider: Provider, question: string, documentation: string, context?: PromptContext) {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (provider.apiKey) headers.authorization = `Bearer ${provider.apiKey}`;

  const response = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(30000),
    body: JSON.stringify({
      model: provider.model,
      temperature: 0.2,
      max_tokens: 110,
      messages: buildMessages(question, documentation, context),
    }),
  });

  if (!response.ok) throw new Error(`llm ${response.status}`);

  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const answer = data.choices?.[0]?.message?.content?.trim() ?? "";
  if (!answer) throw new Error("empty answer");
  return answer;
}

export async function POST(request: Request) {
  let body: { question?: unknown; documentation?: unknown; context?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }

  const question = typeof body.question === "string" ? body.question.trim() : "";
  const documentation = typeof body.documentation === "string" ? body.documentation : "";
  const context = promptContext(body.context);
  if (!question) return Response.json({ error: "missing question" }, { status: 400 });

  for (const provider of providers()) {
    try {
      const answer = await ask(provider, question, documentation, context);
      return Response.json({ answer, source: "model" });
    } catch {
      // try the next provider: cloud first, then the local model
    }
  }

  return Response.json({ error: "model unavailable" }, { status: 502 });
}
