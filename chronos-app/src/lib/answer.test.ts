import { afterEach, describe, expect, it, vi } from "vitest";
import { getChapters, getEpoch } from "./content";
import { answer, extractAnswer } from "./answer";
import { toAnswerContext } from "./experience";

const chapters = getChapters(getEpoch("bucovina-medievala"));
const chapter = chapters[0];
const epoch = getEpoch("bucovina-medievala");
const context = toAnswerContext({
  epochTitle: epoch.titlu,
  period: `${epoch.perioada} · ${chapter.an}`,
  chapter,
  section: chapter.sectiuni[0],
  place: epoch.puncte[0],
  model: {
    id: "voronet-study",
    title: "Studiu de mănăstire cu textură Voroneț",
    src: "/models/manastire.glb",
    description: "Nu este o reconstrucție documentată.",
    credit: "Echipa CHRONOS",
  },
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("extractAnswer", () => {
  it("answers from the documentation when the question matches", () => {
    expect(extractAnswer("Când a fost zidit Voronețul?", chapter)).toMatch(
      /1488/,
    );
  });

  it("explains when the documentation does not cover the question", () => {
    expect(extractAnswer("zzz qqq", chapter)).toContain(
      "Nu am găsit informații",
    );
  });

  it("uses only sentences from the documentation", () => {
    const reply = extractAnswer("Voroneț", chapter);
    const sentences = reply.split(/(?<=[.!?])\s+/).filter(Boolean);
    expect(sentences.length).toBeGreaterThan(0);
    for (const sentence of sentences) {
      expect(chapter.documentatie).toContain(sentence);
    }
  });

  it("combines several sentences for a broad question", () => {
    const reply = extractAnswer("Voroneț mănăstiri UNESCO pictură", chapter);
    expect(reply.split(/(?<=[.!?])\s+/).filter(Boolean).length).toBeGreaterThan(
      1,
    );
  });

  it("does not answer from another chapter's documentation", () => {
    expect(chapters[1].documentatie).not.toContain(
      extractAnswer("Când a domnit Ștefan?", chapter),
    );
  });
});

describe("answer", () => {
  it("returns the model answer when the API responds", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(
      JSON.stringify({ answer: "Răspuns formulat de model.", source: "model" }),
            { status: 200 },
          ),
        ),
    );
    expect(await answer("Ce este Voronețul?", chapter, context)).toEqual({
      text: "Răspuns formulat de model.",
      source: "model",
    });
  });

  it("falls back to the documentation when the model is unreachable", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("ECONNREFUSED")),
    );
    expect(await answer("Când a fost zidit Voronețul?", chapter, context)).toMatchObject({
      text: expect.stringMatching(/1488/),
      source: "extractive",
    });
  });

  it("falls back when the API answers with an error status", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response("boom", { status: 500 })),
    );
    expect(await answer("Când a fost zidit Voronețul?", chapter, context)).toMatchObject({
      text: expect.stringMatching(/1488/),
      source: "extractive",
    });
  });

  it("uses the selected visual metadata for an offline model question", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    expect(await answer("Ce reprezintă studiul 3D selectat?", chapter, context)).toEqual({
      text: "Studiu de mănăstire cu textură Voroneț: Nu este o reconstrucție documentată. Credit: Echipa CHRONOS",
      source: "extractive",
    });
  });
});
