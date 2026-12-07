// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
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
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      epoch.capitole[0].titlu,
    );
    expect(screen.queryByText(/alege un capitol/i)).toBeNull();
  });
  it("resets the section when changing chapters", () => {
    render(<EpochExperience epoch={epoch} />);
    fireEvent.change(screen.getByLabelText("EXPLOREAZĂ CAPITOLUL"), {
      target: { value: "1" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: /Curtea lui Ștefan cel Mare/ }),
    );
    expect(
      (screen.getByLabelText("EXPLOREAZĂ CAPITOLUL") as HTMLSelectElement)
        .value,
    ).toBe("0");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      epoch.capitole[1].titlu,
    );
  });
  it("picks a random moment and opens the chat on demand", () => {
    render(<EpochExperience epoch={epoch} />);
    fireEvent.click(screen.getByRole("button", { name: /Surprinde-mă/ }));
    expect(epoch.capitole.map((c) => c.titlu)).toContain(
      screen.getByRole("heading", { level: 1 }).textContent,
    );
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
    expect(body.text).toBe(getEpoch("asediul-sucevei").capitole[0].sectiuni[0].text);
    expect(speak).not.toHaveBeenCalled();
  });
});
