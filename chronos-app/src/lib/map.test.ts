import { describe, expect, it } from "vitest";
import { getEpoch } from "./content";
import { findClosestSection, findMentionedPoi } from "./map";

const epoch = getEpoch("bucovina-medievala");
const asediu = getEpoch("asediul-sucevei").capitole[0];

describe("findMentionedPoi", () => {
  it("finds the monastery named in the text", () => {
    const poi = findMentionedPoi("Spune-mi despre Mănăstirea Humor.", epoch.puncte);
    expect(poi?.id).toBe("humor");
  });

  it("matches without diacritics", () => {
    const poi = findMentionedPoi("ce stii despre manastirea voronet?", epoch.puncte);
    expect(poi?.id).toBe("voronet");
  });

  it("prefers the place named first", () => {
    const poi = findMentionedPoi("Compară Sucevița cu Cetatea Suceava.", epoch.puncte);
    expect(poi?.id).toBe("sucevita");
  });

  it("returns null when no place is named", () => {
    expect(findMentionedPoi("Ce este o frescă?", epoch.puncte)).toBeNull();
  });
});

describe("findClosestSection", () => {
  it("picks the siege section when the answer talks about cannons", () => {
    const section = findClosestSection(
      "Tunurile au bătut zidul, dar piatră cetății a ținut. Apărătorii trăgeau de sus.",
      asediu.sectiuni,
    );
    expect(section?.titlu).toBe("Tunurile");
  });

  it("picks the night section for a night raid answer", () => {
    const section = findClosestSection(
      "Pe timp de noapte au ars podurile și au otrăvit fântânile din afara cetății.",
      asediu.sectiuni,
    );
    expect(section?.titlu).toBe("Noaptea lor");
  });

  it("returns null when nothing matches", () => {
    expect(findClosestSection("Bună ziua.", asediu.sectiuni)).toBeNull();
  });
});
