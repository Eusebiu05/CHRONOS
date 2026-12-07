// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import Home from "@/app/page";

type ResultEvent = { results: ArrayLike<ArrayLike<{ transcript: string }>> };

class FakeRecognition {
  static latest: FakeRecognition | null = null;
  lang = "";
  interimResults = false;
  continuous = false;
  onresult: ((event: ResultEvent) => void) | null = null;
  onerror: ((event: { error: string }) => void) | null = null;
  onend: (() => void) | null = null;

  constructor() {
    FakeRecognition.latest = this;
  }

  start() {}
  stop() {}
}

beforeEach(() => {
  FakeRecognition.latest = null;
  (window as unknown as { SpeechRecognition: typeof FakeRecognition }).SpeechRecognition =
    FakeRecognition;
});

afterEach(cleanup);

describe("chapter switching", () => {
  it("does not resend the last voice question in the new chapter", async () => {
    render(<Home />);

    fireEvent.click(screen.getByLabelText("Pornește microfonul"));
    await act(async () => {
      FakeRecognition.latest?.onresult?.({
        results: [[{ transcript: "Când a fost zidit Voronețul?" }]],
      });
    });
    await waitFor(() =>
      expect(screen.getAllByText("Când a fost zidit Voronețul?")).toHaveLength(1),
    );

    fireEvent.click(
      screen.getAllByRole("button", { name: /Curtea lui Ștefan cel Mare/ })[0],
    );
    await new Promise((resolve) => setTimeout(resolve, 50));

    expect(screen.queryByText("Când a fost zidit Voronețul?")).toBeNull();
  });
});
