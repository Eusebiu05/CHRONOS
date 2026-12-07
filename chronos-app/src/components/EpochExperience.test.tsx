// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getEpoch } from "@/lib/content";
import { EpochExperience } from "./EpochExperience";

const { client } = vi.hoisted(() => {
  const client = {
    lastCommand: null as unknown,
    send: () => {},
    onEvent: () => () => {},
  };
  return { client };
});

vi.mock("@/lib/robot/mock", () => ({
  clampSpeed: (value: number) => Math.max(0, Math.min(255, value)),
  createMockRobot: () => client,
}));

vi.mock("@/lib/robot/bridge", () => ({
  createBridgeRobot: () => client,
}));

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
const epoch = getEpoch("bucovina-medievala");
afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.clearAllMocks();
});

describe("EpochExperience", () => {
  it("opens directly into the first story without a blocking chooser", () => {
    render(<EpochExperience epoch={epoch} />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      epoch.capitole[0].titlu,
    );
    expect(screen.queryByText(/alege un capitol/i)).toBeNull();
  });
  it("keeps the story accessible from the scene controls", () => {
    render(<EpochExperience epoch={epoch} />);
    expect(
      screen.getByRole("button", { name: /Ascultă povestea acestui fragment/ }),
    ).toBeTruthy();
    expect(screen.getByRole("textbox")).toBeTruthy();
  });
  it("does not expose robot controls in the demo", () => {
    render(<EpochExperience epoch={getEpoch("asediul-sucevei")} />);
    expect(screen.queryByRole("link", { name: /robot/i })).toBeNull();
    expect(screen.queryByRole("button", { name: /robot/i })).toBeNull();
  });

  it("trimite speak cu id-ul secțiunii către robot", async () => {
    const speak = vi.fn();
    Object.defineProperty(window, "speechSynthesis", {
      value: { speak, cancel: vi.fn() },
      configurable: true,
    });
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        lang = "";
        onstart = null;
        onend = null;
        onerror = null;
        constructor(public text: string) {}
      },
    );
    const fetchMock = vi.fn().mockResolvedValue({
      json: async () => ({ sent: true }),
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubEnv("NEXT_PUBLIC_ROBOT_WS", "bridge");

    render(<EpochExperience epoch={getEpoch("asediul-sucevei")} />);
    speak.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /Ascultă povestea/ }));

    await vi.waitFor(() =>
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/robot/say",
        expect.objectContaining({ method: "POST" }),
      ),
    );
    const body = JSON.parse(
      (fetchMock.mock.calls[0][1] as { body: string }).body,
    ) as { text: string };
    const firstChapter = getEpoch("asediul-sucevei").capitole[0];
    expect(body.text).toBe(
      firstChapter.sectiuni.map((s) => s.text).join(" "),
    );
    expect(speak).not.toHaveBeenCalled();
  });
});
