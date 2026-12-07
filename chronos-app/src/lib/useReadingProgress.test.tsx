// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useReadingProgress } from "./useReadingProgress";

afterEach(() => localStorage.clear());

describe("reading progress", () => {
  it("persists only explicitly completed fragments", () => {
    const { result } = renderHook(() => useReadingProgress());
    expect(result.current.completed.size).toBe(0);
    act(() => result.current.toggle("bucovina-medievala:manastirile-pictate:0"));
    expect(result.current.completed.has("bucovina-medievala:manastirile-pictate:0")).toBe(true);
    expect(localStorage.getItem("chronos:reading-progress:v1")).toContain("manastirile-pictate");
  });
});
