type Provider = { baseUrl: string; model: string; apiKey?: string };
type DriveCommand = "F" | "B" | "L" | "R" | "S";
type Intent = { command: DriveCommand; durationMs: number; explanation: string };

const SYSTEM_PROMPT = `You are a robot motion intent interpreter for CHRONOS. Interpret the user's Romanian or English natural-language request and return exactly one JSON object with keys command, durationMs, explanation. The only allowed commands are F (forward), B (backward), L (rotate left), R (rotate right), and S (stop/no safe movement). Never return code, extra fields, a sequence, speed, or any other action. If the request is ambiguous, not a direct movement request, or asks for more than one movement, choose S and explain briefly. For F/B/L/R choose a short duration from 100 to 500 milliseconds based on the request; use 250 milliseconds by default. For S durationMs must be 0. This is a bounded action selector, not a chat response. Return valid JSON only.`;

function providers(): Provider[] {
  const model = process.env.LLM_MODEL ?? "qwen2.5-3b-instruct-q4_k_m";
  const result: Provider[] = [];
  if (process.env.LLM_BASE_URL) {
    result.push({
      baseUrl: process.env.LLM_BASE_URL.replace(/\/+$/, ""),
      model,
      apiKey: process.env.LLM_API_KEY,
    });
  }
  result.push({ baseUrl: "http://127.0.0.1:8080/v1", model: "qwen2.5-3b-instruct-q4_k_m" });
  return result;
}

function parseIntent(raw: string): Intent | null {
  const cleaned = raw.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  let value: unknown;
  try {
    value = JSON.parse(cleaned);
  } catch {
    return null;
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const candidate = value as Record<string, unknown>;
  const command = candidate.command;
  const durationMs = candidate.durationMs;
  const explanation = candidate.explanation;
  if (command !== "F" && command !== "B" && command !== "L" && command !== "R" && command !== "S") return null;
  if (typeof durationMs !== "number" || !Number.isInteger(durationMs)) return null;
  if (command === "S" ? durationMs !== 0 : durationMs < 100 || durationMs > 500) return null;
  if (typeof explanation !== "string" || explanation.length === 0) return null;
  return { command, durationMs, explanation: explanation.slice(0, 180) };
}

async function interpret(provider: Provider, request: string): Promise<Intent> {
  const headers: Record<string, string> = { "content-type": "application/json" };
  if (provider.apiKey) headers.authorization = `Bearer ${provider.apiKey}`;
  const response = await fetch(`${provider.baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    signal: AbortSignal.timeout(15_000),
    body: JSON.stringify({
      model: provider.model,
      temperature: 0.1,
      max_tokens: 120,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: request },
      ],
    }),
  });
  if (!response.ok) throw new Error(`llm ${response.status}`);
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const raw = data.choices?.[0]?.message?.content ?? "";
  const result = parseIntent(raw);
  if (!result) throw new Error("invalid structured intent");
  return result;
}

export async function POST(request: Request) {
  let body: { request?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "invalid json" }, { status: 400 });
  }
  const text = typeof body.request === "string" ? body.request.trim() : "";
  if (!text || text.length > 500) return Response.json({ error: "request must contain 1-500 characters" }, { status: 400 });

  for (const provider of providers()) {
    try {
      const intent = await interpret(provider, text);
      return Response.json({ ...intent, source: "model" });
    } catch {
      // A malformed or unavailable model response never reaches the robot.
    }
  }
  return Response.json({ error: "model unavailable or returned an invalid motion command" }, { status: 502 });
}
