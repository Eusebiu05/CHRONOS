// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getEpoch } from "@/lib/content";
import { EpochExperience } from "./EpochExperience";

const { sent, client } = vi.hoisted(() => {
  const sent: { name: string; args: Record<string, unknown> }[] = [];
  return {
    sent,
    client: {
      lastCommand: null as unknown,
      send: (name: string, args: Record<string, unknown> = {}) => {
        sent.push({ name, args });
      },
      onEvent: () => () => {},
    },
  };
});

vi.mock("@/lib/robot/mock", () => ({
  clampSpeed: (value: number) => Math.max(0, Math.min(255, value)),
  createMockRobot: () => client,
}));

vi.mock("@/lib/robot/ws", () => ({
  createWebSocketRobot: () => client,
}));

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
    sent.length = 0;
    vi.stubEnv("NEXT_PUBLIC_ROBOT_WS", "ws://test-robot");

    render(<EpochExperience epoch={getEpoch("asediul-sucevei")} />);
    fireEvent.click(screen.getAllByRole("button", { name: /Asediul din 1476/ })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Detalii" }));
    speak.mockClear();
    fireEvent.click(screen.getByRole("button", { name: /Pornește scena/ }));

    await vi.waitFor(() =>
      expect(sent).toContainEqual({
        name: "speak",
        args: { id: "asediul-sucevei/0/0" },
      }),
    );
    expect(speak).not.toHaveBeenCalled();
  });
});
