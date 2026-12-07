// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { getChapters, getEpoch } from "@/lib/content";
import type { ExperienceContext } from "@/lib/experience";
import { MODEL_CATALOG } from "@/lib/modelCatalog";
import { ChatPanel } from "./ChatPanel";

const epoch = getEpoch("bucovina-medievala");
const chapter = getChapters(epoch)[0];
const context: ExperienceContext = {
  epochTitle: epoch.titlu,
  period: `${epoch.perioada} · ${chapter.an}`,
  chapter,
  section: chapter.sectiuni[0],
  place: epoch.puncte[0],
  model: MODEL_CATALOG[0],
};
const stt = { supported: false, listening: false, error: null, start: () => {}, stop: () => {} };

function renderChat(props: Partial<ComponentProps<typeof ChatPanel>> = {}) {
  return render(<ChatPanel
    chapter={chapter}
    context={context}
    arAvailability="not-checked"
    canSendToRobot={false}
    onSendToRobot={() => false}
    onSpeak={() => {}}
    stt={stt}
    transcript={null}
    {...props}
  />);
}

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe("ChatPanel", () => {
  it("asks about a section when its chip is clicked", async () => {
    const onSpeak = vi.fn();
    renderChat({ onSpeak });

    fireEvent.click(screen.getByRole("button", { name: "Mănăstirea Humor" }));

    await waitFor(() =>
      expect(screen.getAllByText(/Spune-mi despre Mănăstirea Humor/)).toHaveLength(1),
    );
    expect(onSpeak).toHaveBeenCalled();
  });

  it("toggles voice output", () => {
    const onToggleVoice = vi.fn();
    render(
      <ChatPanel
        chapter={chapter}
        context={context}
        arAvailability="not-checked"
        canSendToRobot={false}
        onSendToRobot={() => false}
        onSpeak={() => {}}
        stt={stt}
        transcript={null}
        voiceOn
        onToggleVoice={onToggleVoice}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: /voce/i }));

    expect(onToggleVoice).toHaveBeenCalled();
  });

  it("tells the page which question was asked", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const onAnswer = vi.fn();
    render(
      <ChatPanel chapter={chapter} context={context} arAvailability="available" canSendToRobot={false} onSendToRobot={() => false} onSpeak={() => {}} stt={stt} transcript={null} onAnswer={onAnswer} />,
    );

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Spune-mi despre Mănăstirea Humor." } });
    fireEvent.click(screen.getByRole("button", { name: "Trimite" }));

    await waitFor(() => expect(onAnswer).toHaveBeenCalledWith("Spune-mi despre Mănăstirea Humor."));
    vi.unstubAllGlobals();
  });

  it("shows a spoken announcement inside the conversation", async () => {
    render(
      <ChatPanel
        chapter={chapter}
        context={context}
        arAvailability="not-checked"
        canSendToRobot={false}
        onSendToRobot={() => false}
        onSpeak={() => {}}
        stt={stt}
        transcript={null}
        announcement={{ text: "Mănăstirea Humor a fost ridicată în 1530.", seq: 1 }}
      />,
    );

    expect(await screen.findByText("Mănăstirea Humor a fost ridicată în 1530.")).toBeTruthy();
  });

  it("keeps the conversation for the selected chapter, place, and model", async () => {
    localStorage.clear();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    renderChat();

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Ce este Voronețul?" } });
    fireEvent.click(screen.getByRole("button", { name: "Trimite" }));

    await waitFor(() =>
      expect(localStorage.getItem(`chronos:chat:${chapter.id}:voronet:voronet-study`)).toContain("Ce este Voronețul?"),
    );
    vi.unstubAllGlobals();
  });

  it("loads a saved thread before writing the initial scripted message", async () => {
    localStorage.clear();
    const key = `chronos:chat:${chapter.id}:voronet:voronet-study`;
    localStorage.setItem(key, JSON.stringify([
      { role: "user", text: "Ce spune despre Voroneț?" },
      { role: "bot", text: "Răspuns păstrat.", source: "extractive" },
    ]));
    renderChat();
    expect(await screen.findByText("Răspuns păstrat.")).toBeTruthy();
    expect(JSON.parse(localStorage.getItem(key) ?? "[]")).toHaveLength(2);
  });

  it("labels predefined messages separately from model answers", () => {
    renderChat();
    expect(screen.getByText("Text predefinit")).toBeTruthy();
  });

  it("sends a physical action only after the user presses its button", () => {
    localStorage.clear();
    const onSendToRobot = vi.fn(() => true);
    renderChat({ canSendToRobot: true, onSendToRobot });
    fireEvent.click(screen.getAllByRole("button", { name: "Trimite acest răspuns la robot" })[0]);
    expect(onSendToRobot).toHaveBeenCalledWith(chapter.replici[0]);
    expect(screen.getByText(/redarea fizică nu este confirmată/i)).toBeTruthy();
  });
});
