import { describe, expect, it } from "vitest";
import { SYSTEM_PROMPT, buildMessages } from "./prompt";

describe("prompt", () => {
  it("pins the answer style and length", () => {
    expect(SYSTEM_PROMPT).toMatch(/trei propoziții/);
    expect(SYSTEM_PROMPT).toMatch(/60 de cuvinte/);
    expect(SYSTEM_PROMPT).toMatch(/doar fapte/i);
  });

  it("puts the documentation in the system message and the question last", () => {
    const messages = buildMessages("Ce este Voronețul?", "DOC-ISTORIC", {
      chapterTitle: "Mănăstirile pictate",
      placeTitle: "Mănăstirea Humor",
      modelTitle: "Studiu 3D",
    });
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe("system");
    expect(messages[0].content).toContain("DOC-ISTORIC");
    expect(messages[0].content).toContain("Contextul vizitei (metadata, nu sursă istorică)");
    expect(messages[0].content).toContain("Mănăstirea Humor");
    expect(messages[1]).toEqual({ role: "user", content: "Ce este Voronețul?" });
  });
});
