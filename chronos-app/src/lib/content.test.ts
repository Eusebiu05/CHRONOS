import { describe, expect, it } from "vitest";
import { getEpoch, getEpochList, getChapters } from "./content";
import { COMMAND_NAMES } from "./robot/protocol";

describe("content", () => {
  it("loads the bucovina epoch", () => {
    expect(getEpoch("bucovina-medievala").titlu).toBe("Bucovina medievală");
  });

  it("returns chapters with required fields", () => {
    for (const chapter of getChapters(getEpoch("bucovina-medievala"))) {
      expect(chapter.id).toBeTruthy();
      expect(chapter.documentatie.length).toBeGreaterThan(100);
      expect(Array.isArray(chapter.replici)).toBe(true);
      expect(chapter.sectiuni.length).toBeGreaterThan(2);
    }
  });

  it("builds the documentation from the sections", () => {
    const chapter = getChapters(getEpoch("bucovina-medievala"))[0];
    for (const section of chapter.sectiuni) {
      expect(chapter.documentatie).toContain(section.text);
    }
  });

  it("gives every chapter verifiable sources", () => {
    for (const chapter of getChapters(getEpoch("bucovina-medievala"))) {
      expect(chapter.surse.length).toBeGreaterThan(0);
      for (const source of chapter.surse) {
        expect(source.url).toMatch(/^https:\/\//);
        expect(source.titlu.length).toBeGreaterThan(3);
      }
    }
  });

  it("exposes both epochs with complete points", () => {
    const list = getEpochList();
    expect(list.map((epoch) => epoch.id).sort()).toEqual([
      "asediul-sucevei",
      "bucovina-habsburgica",
      "bucovina-medievala",
    ]);

    for (const summary of list) {
      const epoch = getEpoch(summary.id);
      expect(epoch.puncte.length).toBeGreaterThan(2);
      for (const poi of epoch.puncte) {
        const chapter = epoch.capitole.find((item) => item.id === poi.capitolId);
        expect(chapter).toBeDefined();
        expect(chapter?.sectiuni.some((section) => section.titlu === poi.sectiune)).toBe(true);
      }
      for (const chapter of epoch.capitole) {
        expect(chapter.surse.length).toBeGreaterThan(0);
        expect(chapter.documentatie.length).toBeGreaterThan(100);
        for (const section of chapter.sectiuni) {
          for (const action of section.actiuni ?? []) {
            expect(COMMAND_NAMES).toContain(action.name);
          }
        }
      }
    }
  });

  it("points every map marker at an existing section and image", () => {
    const epoch = getEpoch("bucovina-medievala");
    expect(epoch.puncte.length).toBeGreaterThanOrEqual(6);
    for (const poi of epoch.puncte) {
      const chapter = epoch.capitole.find((item) => item.id === poi.capitolId);
      expect(chapter).toBeDefined();
      expect(chapter?.sectiuni.some((section) => section.titlu === poi.sectiune)).toBe(true);
      expect(poi.imagine).toMatch(/^\/media\/.+\.jpg$/);
      expect(poi.lat).toBeGreaterThan(47);
      expect(poi.lon).toBeGreaterThan(25);
    }
  });

  it("throws a readable error for an unknown epoch", () => {
    expect(() => getEpoch("nu-exista")).toThrow(/unknown epoch/i);
  });
});
