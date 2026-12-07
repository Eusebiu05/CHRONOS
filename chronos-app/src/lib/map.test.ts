import { describe, expect, it } from "vitest";
import { MAX_YEAR, poisUpToYear } from "./map";

const puncte = [
  { id: "a", an: 1388 },
  { id: "b", an: 1488 },
  { id: "c", an: 1585 },
];

describe("poisUpToYear", () => {
  it("keeps only places built by that year", () => {
    expect(poisUpToYear(puncte, 1490).map((poi) => poi.id)).toEqual(["a", "b"]);
  });

  it("shows everything in the final year", () => {
    expect(poisUpToYear(puncte, MAX_YEAR)).toHaveLength(3);
  });

  it("shows nothing before the earliest place exists", () => {
    expect(poisUpToYear(puncte, 1300)).toEqual([]);
  });
});
