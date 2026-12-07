// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getEpoch } from "@/lib/content";
import { EpochExperience } from "./EpochExperience";

vi.mock("./LeafletMap", () => ({
  LeafletMap: () => <div data-testid="leaflet" />,
}));

const epoch = getEpoch("bucovina-medievala");
const titles = [
  ...epoch.capitole.map((chapter) => chapter.titlu),
  ...epoch.puncte.map((poi) => poi.titlu),
];

afterEach(cleanup);

describe("EpochExperience", () => {
  it("starts with the chapter chooser", () => {
    render(<EpochExperience epoch={epoch} />);
    expect(screen.getByText(/alege un capitol/i)).toBeTruthy();
  });

  it("shows the chosen chapter", () => {
    render(<EpochExperience epoch={epoch} />);
    fireEvent.click(
      screen.getAllByRole("button", { name: /Curtea lui Ștefan cel Mare/ })[0],
    );
    expect(screen.getByRole("heading", { name: "Curtea lui Ștefan cel Mare" })).toBeTruthy();
  });

  it("picks a random moment and opens the chat on demand", () => {
    render(<EpochExperience epoch={epoch} />);
    fireEvent.click(screen.getByRole("button", { name: "Aleatoriu" }));
    const heading = screen.getByRole("heading", { level: 1 }).textContent ?? "";
    expect(titles).toContain(heading);
    fireEvent.click(screen.getByRole("button", { name: "Chat" }));
    expect(screen.getByRole("textbox")).toBeTruthy();
  });

  it("offers the robot scene for the siege epoch", () => {
    const siege = getEpoch("asediul-sucevei");
    render(<EpochExperience epoch={siege} />);
    fireEvent.click(screen.getAllByRole("button", { name: /Asediul din 1476/ })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Detalii" }));
    expect(screen.getByRole("button", { name: /Pornește scena/ })).toBeTruthy();
  });
});
