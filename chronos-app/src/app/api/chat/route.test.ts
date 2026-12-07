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

const reply = (content: string) =>
  new Response(JSON.stringify({ choices: [{ message: { content } }] }), { status: 200 });

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe("POST /api/chat", () => {
  it("sends the api key when one is configured", async () => {
    vi.stubEnv("LLM_BASE_URL", "https://example.test/v1");
    vi.stubEnv("LLM_MODEL", "test-model");
    vi.stubEnv("LLM_API_KEY", "secret-key");
    const llm = vi.fn().mockResolvedValue(reply("răspuns cloud"));
    vi.stubGlobal("fetch", llm);

    const response = await call({
      question: "Ce e Voronețul?",
      documentation: "DOC",
      context: { chapterTitle: "Mănăstirile pictate", placeTitle: "Mănăstirea Humor", modelTitle: "Studiu 3D" },
    });

    expect(await response.json()).toMatchObject({ answer: "răspuns cloud", source: "model" });
    const [url, init] = llm.mock.calls[0];
    expect(String(url)).toBe("https://example.test/v1/chat/completions");
    expect((init.headers as Record<string, string>).authorization).toBe("Bearer secret-key");
    expect(JSON.parse(String(init.body)).messages[0].content).toContain("Mănăstirea Humor");
  });

  it("falls back to the local model when the cloud fails", async () => {
    vi.stubEnv("LLM_BASE_URL", "https://example.test/v1");
    vi.stubEnv("LLM_MODEL", "cloud-model");
    const llm = vi
      .fn()
      .mockRejectedValueOnce(new Error("no network"))
      .mockResolvedValueOnce(reply("răspuns local"));
    vi.stubGlobal("fetch", llm);

    const response = await call({ question: "Ce e Voronețul?", documentation: "DOC" });

    expect(await response.json()).toMatchObject({ answer: "răspuns local", source: "model" });
    expect(String(llm.mock.calls[1][0])).toMatch(/127\.0\.0\.1:8080/);
  });

  it("returns 502 when nothing answers", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("ECONNREFUSED")));

    const response = await call({ question: "?", documentation: "DOC" });

    expect(response.status).toBe(502);
  });

  it("rejects a request without a question", async () => {
    const response = await call({ documentation: "DOC" });
    expect(response.status).toBe(400);
  });
});
