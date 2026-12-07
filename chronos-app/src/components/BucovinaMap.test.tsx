// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useState, type ComponentProps } from "react";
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
const latestYear = Math.max(...epoch.puncte.map((poi) => poi.an));

function renderMap(overrides: Partial<ComponentProps<typeof BucovinaMap>> = {}) {
  return render(
    <BucovinaMap
      epoch={epoch}
      year={latestYear}
      selectedId={null}
      onYearChange={() => {}}
      onSelect={() => {}}
      onAsk={() => {}}
      {...overrides}
    />,
  );
}

function TimelineMap() {
  const [year, setYear] = useState(latestYear);
  return <BucovinaMap epoch={epoch} year={year} selectedId={null} onYearChange={setYear} onSelect={() => {}} onAsk={() => {}} />;
}

afterEach(cleanup);

describe("BucovinaMap", () => {
  it("shows every place in the final year", async () => {
    renderMap();
    for (const poi of epoch.puncte) {
      expect(
        await screen.findByRole("button", { name: `marker ${poi.titlu}` }),
      ).toBeTruthy();
    }
  });

  it("hides places that did not exist yet", async () => {
    render(<TimelineMap />);
    await screen.findByRole("button", { name: "marker Mănăstirea Voroneț" });
    fireEvent.change(screen.getByLabelText("anul"), {
      target: { value: "1500" },
    });
    expect(screen.getByText("1500")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "marker Mănăstirea Sucevița" })).toBeNull();
  });

  it("notifies the owner when the timeline changes", () => {
    const onYearChange = vi.fn();
    renderMap({ onYearChange });
    fireEvent.change(screen.getByLabelText("anul"), { target: { value: "1500" } });
    expect(onYearChange).toHaveBeenCalledWith(1500);
  });

  it("shows the section text and image of the selected marker", async () => {
    renderMap({ selectedId: "humor" });
    expect(await screen.findByText(/prispa deschisă/i)).toBeTruthy();
    expect(screen.getByAltText("Mănăstirea Humor")).toBeTruthy();
  });

  it("reports a selected marker to its owner", async () => {
    const onSelect = vi.fn();
    renderMap({ onSelect });
    fireEvent.click(await screen.findByRole("button", { name: "marker Mănăstirea Humor" }));
    expect(onSelect).toHaveBeenCalledWith(epoch.puncte.find((poi) => poi.id === "humor"));
  });

  it("asks about the selected place", async () => {
    const onAsk = vi.fn();
    renderMap({ selectedId: "humor", onAsk });
    fireEvent.click(screen.getByRole("button", { name: /întreabă/i }));
    expect(onAsk).toHaveBeenCalledWith(
      "Spune-mi despre Mănăstirea Humor.",
      epoch.puncte.find((poi) => poi.id === "humor"),
    );
  });
});
