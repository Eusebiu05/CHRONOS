// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getEpoch } from "@/lib/content";
import { BucovinaMap } from "./BucovinaMap";

const epoch = getEpoch("bucovina-medievala");

afterEach(cleanup);

describe("BucovinaMap", () => {
  it("shows a marker for every point", () => {
    render(<BucovinaMap epoch={epoch} onAsk={() => {}} />);
    for (const poi of epoch.puncte) {
      expect(screen.getByRole("button", { name: poi.titlu })).toBeTruthy();
    }
  });

  it("shows the section text and image of the selected marker", () => {
    render(<BucovinaMap epoch={epoch} onAsk={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Mănăstirea Humor" }));
    expect(screen.getByText(/prispa deschisă/i)).toBeTruthy();
    expect(screen.getByAltText("Mănăstirea Humor")).toBeTruthy();
  });

  it("asks about the selected place", () => {
    const onAsk = vi.fn();
    render(<BucovinaMap epoch={epoch} onAsk={onAsk} />);
    fireEvent.click(screen.getByRole("button", { name: "Mănăstirea Humor" }));
    fireEvent.click(screen.getByRole("button", { name: /întreabă/i }));
    expect(onAsk).toHaveBeenCalledWith("Spune-mi despre Mănăstirea Humor.");
  });
});
