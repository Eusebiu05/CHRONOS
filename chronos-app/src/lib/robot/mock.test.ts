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

  it("rejects values outside the shared protocol", () => {
    const robot = createMockRobot();
    expect(robot.send("setSpeed", { value: 900 })).toBeNull();
    expect(robot.lastCommand).toBeNull();
  });

  it("labels local acknowledgements as simulation and emits no hardware telemetry", () => {
    const robot = createMockRobot();
    const listener = vi.fn();
    robot.onEvent(listener);
    expect(robot.kind).toBe("simulator");
    expect(robot.status).toBe("simulator");
    const id = robot.send("stop");
    expect(id).toMatch(/^sim-/);
    expect(listener).toHaveBeenCalledWith({ name: "ack", args: { id } });
    expect(listener).not.toHaveBeenCalledWith(expect.objectContaining({ name: "telemetry" }));
  });
});
