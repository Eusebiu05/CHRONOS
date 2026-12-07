import { describe, expect, it } from "vitest";
import { getChapters, getEpoch } from "./content";
import { answer } from "./answer";

const chapter = getChapters(getEpoch("bucovina-medievala"))[0];

describe("answer", () => {
  it("returns facts relevant to the question", async () => {
    const reply = await answer("Când a fost zidit Voronețul?", chapter);
    expect(reply).toMatch(/1488/);
  });

  it("falls back to the chapter facts when nothing matches", async () => {
    const reply = await answer("zzz qqq", chapter);
    expect(reply).toBe(chapter.fapte[0]);
  });

  it("never invents text outside the chapter", async () => {
    const reply = await answer("Cine a pictat Colosseumul?", chapter);
    expect(chapter.fapte.some((fact) => reply.includes(fact))).toBe(true);
  });
});
