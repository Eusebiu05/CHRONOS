// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { getChapters, getEpoch } from "@/lib/content";
import { ChatPanel } from "./ChatPanel";

const chapter = getChapters(getEpoch("bucovina-medievala"))[0];
const stt = { supported: false, listening: false, error: null, start: () => {}, stop: () => {} };

afterEach(cleanup);

describe("ChatPanel", () => {
  it("asks about a section when its chip is clicked", async () => {
    const onSpeak = vi.fn();
    render(<ChatPanel chapter={chapter} onSpeak={onSpeak} stt={stt} transcript={null} />);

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
      <ChatPanel chapter={chapter} onSpeak={() => {}} stt={stt} transcript={null} onAnswer={onAnswer} />,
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
        onSpeak={() => {}}
        stt={stt}
        transcript={null}
        announcement={{ text: "Mănăstirea Humor a fost ridicată în 1530.", seq: 1 }}
      />,
    );

    expect(await screen.findByText("Mănăstirea Humor a fost ridicată în 1530.")).toBeTruthy();
  });

  it("keeps the conversation for the chapter", async () => {
    localStorage.clear();
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    render(<ChatPanel chapter={chapter} onSpeak={() => {}} stt={stt} transcript={null} />);

    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Ce este Voronețul?" } });
    fireEvent.click(screen.getByRole("button", { name: "Trimite" }));

    await waitFor(() =>
      expect(localStorage.getItem(`chronos:chat:${chapter.id}`)).toContain("Ce este Voronețul?"),
    );
    vi.unstubAllGlobals();
  });
});
