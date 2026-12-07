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
});
