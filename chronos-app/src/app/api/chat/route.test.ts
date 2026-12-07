import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

const call = (body: unknown) =>
  POST(
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

const modelReply = (content: string) =>
  new Response(
    JSON.stringify({ choices: [{ message: { role: "assistant", content } }] }),
    { status: 200 },
  );

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("POST /api/chat", () => {
  it("sends the documentation to the model and returns its answer", async () => {
    const llm = vi.fn().mockResolvedValue(modelReply("  Voronețul este o mănăstire.  "));
    vi.stubGlobal("fetch", llm);

    const response = await call({ question: "Ce e Voronețul?", documentation: "DOC-ISTORIC" });

    expect(await response.json()).toEqual({ answer: "Voronețul este o mănăstire." });
    const [url, init] = llm.mock.calls[0];
    expect(String(url)).toMatch(/\/chat\/completions$/);
    const payload = JSON.parse(init.body as string);
    expect(payload.messages[0].content).toContain("DOC-ISTORIC");
    expect(payload.messages.at(-1).content).toContain("Ce e Voronețul?");
    expect(payload.max_tokens).toBeGreaterThan(0);
  });

  it("returns 502 when the model cannot be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));

    const response = await call({ question: "?", documentation: "DOC" });

    expect(response.status).toBe(502);
  });

  it("rejects a request without a question", async () => {
    const response = await call({ documentation: "DOC" });
    expect(response.status).toBe(400);
  });
});
