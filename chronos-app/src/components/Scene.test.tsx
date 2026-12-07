// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { getChapters, getEpoch } from "@/lib/content";
import { Scene } from "./Scene";

const chapter = getChapters(getEpoch("bucovina-medievala"))[0];

afterEach(cleanup);

describe("Scene", () => {
  it("shows the chapter by default", () => {
    render(<Scene chapter={chapter} speaking={false} />);
    expect(screen.getByRole("heading", { name: chapter.titlu })).toBeTruthy();
  });

  it("switches to the place mentioned in the conversation", () => {
    render(
      <Scene
        chapter={chapter}
        speaking={false}
        focus={{ titlu: "Mănăstirea Humor", an: 1530, imagine: "/media/humor.jpg" }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Mănăstirea Humor" })).toBeTruthy();
    expect(screen.getByAltText("Mănăstirea Humor").getAttribute("src")).toBe("/media/humor.jpg");
  });
});
