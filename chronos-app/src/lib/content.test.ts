import { describe, expect, it } from "vitest";
import { getEpoch, getChapters } from "./content";

describe("content", () => {
  it("loads the bucovina epoch", () => {
    expect(getEpoch("bucovina-medievala").titlu).toBe("Bucovina medievală");
  });

  it("returns chapters with required fields", () => {
    for (const chapter of getChapters(getEpoch("bucovina-medievala"))) {
      expect(chapter.id).toBeTruthy();
      expect(chapter.documentatie.length).toBeGreaterThan(100);
      expect(Array.isArray(chapter.replici)).toBe(true);
    }
  });

  it("throws a readable error for an unknown epoch", () => {
    expect(() => getEpoch("nu-exista")).toThrow(/unknown epoch/i);
  });
});
