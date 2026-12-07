import { describe, expect, it, vi } from "vitest";
import { createMockRobot } from "./mock";

describe("mock robot", () => {
  it("records the last command", () => {
    const robot = createMockRobot();
    robot.send("move", { dir: "fwd", speed: 200, ms: 400 });
    expect(robot.lastCommand).toEqual({ name: "move", args: { dir: "fwd", speed: 200, ms: 400 } });
  });

  it("keeps only the last command when pressed repeatedly", () => {
    const robot = createMockRobot();
    robot.send("move", { dir: "fwd", speed: 200, ms: 400 });
    robot.send("stop");
    expect(robot.lastCommand?.name).toBe("stop");
  });

  it("clamps speed into 0-255", () => {
    const robot = createMockRobot();
    robot.send("setSpeed", { value: 900 });
    expect(robot.lastCommand?.args.value).toBe(255);
  });

  it("delivers telemetry to subscribers and stops after unsubscribe", () => {
    vi.useFakeTimers();
    const robot = createMockRobot();
    const listener = vi.fn();
    const unsubscribe = robot.onEvent(listener);
    vi.advanceTimersByTime(2500);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ name: "telemetry" }));
    unsubscribe();
    const calls = listener.mock.calls.length;
    vi.advanceTimersByTime(2500);
    expect(listener).toHaveBeenCalledTimes(calls);
    vi.useRealTimers();
  });
});
