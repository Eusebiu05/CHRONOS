import { describe, expect, it } from "vitest";
import { getEpoch } from "./content";
import { findMentionedPoi } from "./map";

const epoch = getEpoch("bucovina-medievala");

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
