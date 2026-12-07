// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getEpoch } from "@/lib/content";
import { BucovinaMap } from "./BucovinaMap";

vi.mock("./LeafletMap", () => ({
  LeafletMap: ({
    puncte,
    onSelect,
  }: {
    puncte: { id: string; titlu: string }[];
    onSelect(id: string): void;
  }) => (
    <div>
      {puncte.map((poi) => (
        <button key={poi.id} type="button" onClick={() => onSelect(poi.id)}>
          marker {poi.titlu}
        </button>
      ))}
    </div>
  ),
}));

const epoch = getEpoch("bucovina-medievala");

afterEach(cleanup);

describe("BucovinaMap", () => {
  it("shows every place in the final year", async () => {
    render(<BucovinaMap epoch={epoch} onAsk={() => {}} />);
    for (const poi of epoch.puncte) {
      expect(
        await screen.findByRole("button", { name: `marker ${poi.titlu}` }),
      ).toBeTruthy();
    }
  });

  it("hides places that did not exist yet", async () => {
    render(<BucovinaMap epoch={epoch} onAsk={() => {}} />);
    await screen.findByRole("button", { name: "marker Mănăstirea Voroneț" });
    fireEvent.change(screen.getByLabelText("anul"), {
      target: { value: "1500" },
    });
    expect(
      screen.queryByRole("button", { name: "marker Mănăstirea Sucevița" }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "marker Mănăstirea Voroneț" }),
    ).toBeTruthy();
  });

  it("shows the section text and image of the selected marker", async () => {
    render(<BucovinaMap epoch={epoch} onAsk={() => {}} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "marker Mănăstirea Humor" }),
    );
    expect(screen.getByText(/prispa deschisă/i)).toBeTruthy();
    expect(screen.getByAltText("Mănăstirea Humor")).toBeTruthy();
  });

  it("asks about the selected place", async () => {
    const onAsk = vi.fn();
    render(<BucovinaMap epoch={epoch} onAsk={onAsk} />);
    fireEvent.click(
      await screen.findByRole("button", { name: "marker Mănăstirea Humor" }),
    );
    fireEvent.click(screen.getByRole("button", { name: /întreabă/i }));
    expect(onAsk).toHaveBeenCalledWith(
      "Spune-mi despre Mănăstirea Humor.",
      "manastirile-pictate",
    );
  });
});
