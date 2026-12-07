import { describe, expect, it } from "vitest";
import { getChapters, getEpoch } from "./content";
import { answer } from "./answer";

const chapters = getChapters(getEpoch("bucovina-medievala"));
const chapter = chapters[0];

describe("answer", () => {
  it("answers from the documentation when the question matches", async () => {
    const reply = await answer("Când a fost zidit Voronețul?", chapter);
    expect(reply).toMatch(/1488/);
  });

  it("returns the opening of the documentation when nothing matches", async () => {
    const reply = await answer("zzz qqq", chapter);
    expect(chapter.documentatie.startsWith(reply)).toBe(true);
  });

  it("uses only sentences from the documentation", async () => {
    const reply = await answer("Cine a pictat Colosseumul?", chapter);
    const sentences = reply.split(/(?<=[.!?])\s+/).filter(Boolean);
    expect(sentences.length).toBeGreaterThan(0);
    for (const sentence of sentences) {
      expect(chapter.documentatie).toContain(sentence);
    }
  });

  it("combines several sentences for a broad question", async () => {
    const reply = await answer("Voroneț mănăstiri UNESCO pictură", chapter);
    expect(reply.split(/(?<=[.!?])\s+/).filter(Boolean).length).toBeGreaterThan(1);
  });

  it("does not answer from another chapter's documentation", async () => {
    const reply = await answer("Când a domnit Ștefan cel Mare?", chapter);
    expect(chapters[1].documentatie).not.toContain(reply);
  });
});
