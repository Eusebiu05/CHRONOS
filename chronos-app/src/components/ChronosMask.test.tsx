// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ChronosMask } from "./ChronosMask";

afterEach(cleanup);

const nextFrame = () =>
  new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

describe("ChronosMask", () => {
  it("randeaza masca cu gura aproape inchisa la nivel zero", () => {
    const { container, getByRole } = render(
      <ChronosMask level={{ current: 0 }} />,
    );
    expect(getByRole("img").getAttribute("aria-label")).toContain("CHRONOS");
    const mouth = container.querySelector("ellipse.chronos-mouth");
    expect(Number(mouth?.getAttribute("ry"))).toBeLessThan(2.5);
  });

  it("deschide gura cand vocea urca", async () => {
    const level = { current: 0 };
    const { container } = render(<ChronosMask level={level} speaking />);
    level.current = 1;
    for (let i = 0; i < 12; i += 1) await nextFrame();
    const mouth = container.querySelector("ellipse.chronos-mouth");
    expect(Number(mouth?.getAttribute("ry"))).toBeGreaterThan(4);
  });
});
