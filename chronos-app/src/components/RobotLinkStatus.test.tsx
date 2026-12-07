// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { createMockRobot } from "@/lib/robot/mock";
import { RobotLinkStatus } from "./RobotLinkStatus";

afterEach(cleanup);

describe("RobotLinkStatus", () => {
  it("identifies local simulation and never implies a physical acknowledgement", () => {
    const robot = createMockRobot();
    render(<RobotLinkStatus robot={robot} status={robot.status} />);
    expect(screen.getByText("Simulator local")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "STOP" }));
    expect(screen.getByText("STOP simulat")).toBeTruthy();
    expect(screen.getByText(/Robotul fizic nu este conectat/)).toBeTruthy();
  });
});
