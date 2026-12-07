// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getEpoch } from "@/lib/content";
import { EpochExperience } from "./EpochExperience";

vi.mock("./LeafletMap", () => ({
  LeafletMap: ({ onSelect }: { onSelect(id: string): void }) => (
    <button onClick={() => onSelect("cetatea-sucevei")}>
      Selectează cetatea
    </button>
  ),
}));
vi.mock("@/lib/answer", () => ({
  answer: vi.fn(async (_q, chapter) => chapter.titlu),
}));
import { answer } from "@/lib/answer";
const epoch = getEpoch("bucovina-medievala");
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});

describe("EpochExperience", () => {
  it("opens directly into the first story without a blocking chooser", () => {
    render(<EpochExperience epoch={epoch} />);
    expect(screen.getByRole("heading", { name: epoch.capitole[0].titlu }).textContent).toBe(epoch.capitole[0].titlu);
    expect(screen.queryByText(/alege un capitol/i)).toBeNull();
  });
  it("resets the section when changing chapters", () => {
    render(<EpochExperience epoch={epoch} />);
    fireEvent.change(screen.getByLabelText("ALEGE FRAGMENTUL"), {
      target: { value: "1" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Curtea lui Ștefan cel Mare/ }),
    );
    expect(
      (screen.getByLabelText("ALEGE FRAGMENTUL") as HTMLSelectElement)
        .value,
    ).toBe("0");
    expect(screen.getByRole("heading", { name: epoch.capitole[1].titlu }).textContent).toBe(epoch.capitole[1].titlu);
  });
  it("picks a random moment and opens the chat on demand", () => {
    render(<EpochExperience epoch={epoch} />);
    fireEvent.click(screen.getByRole("button", { name: /Surprinde-mă/ }));
    expect(screen.getByRole("heading", { name: /Mănăstirile pictate|Curtea lui Ștefan cel Mare/ })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Întreabă ghidul" }));
    expect(screen.getByRole("textbox")).toBeTruthy();
  });
  it("asks about a selected section only once", async () => {
    render(<EpochExperience epoch={epoch} />);
    fireEvent.click(screen.getByRole("button", { name: /Hai să vorbim/ }));
    await waitFor(() => expect(answer).toHaveBeenCalledTimes(1));
    fireEvent.click(
      screen.getByRole("button", { name: /Curtea lui Ștefan cel Mare/ }),
    );
    expect(answer).toHaveBeenCalledTimes(1);
  });
  it("labels the local simulator and keeps the emergency stop available", () => {
    render(<EpochExperience epoch={getEpoch("asediul-sucevei")} />);
    expect(screen.getByRole("button", { name: "STOP" })).toBeTruthy();
    expect(screen.getByText(/Comenzile sunt doar simulate local/)).toBeTruthy();
  });
  it("opens the chronicler companion from mobile navigation", () => {
    render(<EpochExperience epoch={epoch} />);
    const guideNavigation = screen.getByRole("navigation", { name: "Navigare experiență" });
    const guideButton = within(guideNavigation).getByRole("button", { name: "Ghid" });
    fireEvent.click(guideButton);
    expect(guideButton.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("textbox", { name: "Întrebarea ta pentru ghid" })).toBeTruthy();
    expect(screen.getByText("Robot fizic indisponibil")).toBeTruthy();
  });
  it("opens the chapter reading panel from the story scene", () => {
    render(<EpochExperience epoch={epoch} />);
    fireEvent.click(screen.getByRole("button", { name: /Citește fragmentul/ }));
    const guideNavigation = screen.getByRole("navigation", { name: "Navigare experiență" });
    expect(within(guideNavigation).getByRole("button", { name: "Ghid" }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByLabelText("ALEGE FRAGMENTUL")).toBeTruthy();
  });
});
