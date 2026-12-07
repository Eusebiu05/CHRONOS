import { describe, expect, it, vi } from "vitest";
import { createWebSocketRobot } from "./ws";

class FakeSocket {
  static last: FakeSocket | null = null;
  sent: string[] = [];
  readyState = 1;
  onopen: (() => void) | null = null;
  onclose: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;

  constructor(public url: string) {
    FakeSocket.last = this;
  }

  send(data: string) {
    this.sent.push(data);
  }

  close() {}
}

const withFakeSocket = () => {
  vi.stubGlobal("WebSocket", FakeSocket as unknown as typeof WebSocket);
  return () => vi.unstubAllGlobals();
};

describe("createWebSocketRobot", () => {
  it("connects to the given url", () => {
    const restore = withFakeSocket();
    createWebSocketRobot("ws://192.168.0.10:81");
    expect(FakeSocket.last?.url).toBe("ws://192.168.0.10:81");
    restore();
  });

  it("sends a versioned command envelope", () => {
    const restore = withFakeSocket();
    const robot = createWebSocketRobot("ws://robot");
    robot.send("move", { dir: "fwd", speed: 200, ms: 400 });
    const frame = JSON.parse(FakeSocket.last!.sent[0]);
    expect(frame).toMatchObject({
      v: 1,
      type: "cmd",
      name: "move",
      args: { dir: "fwd", speed: 200, ms: 400 },
    });
    expect(typeof frame.id).toBe("string");
    restore();
  });

  it("delivers incoming events to subscribers", () => {
    const restore = withFakeSocket();
    const robot = createWebSocketRobot("ws://robot");
    const listener = vi.fn();
    robot.onEvent(listener);
    FakeSocket.last!.onmessage?.({
      data: JSON.stringify({ type: "event", name: "telemetry", args: { distanceCm: 42, state: "idle" } }),
    });
    expect(listener).toHaveBeenCalledWith({
      name: "telemetry",
      args: { distanceCm: 42, state: "idle" },
    });
    restore();
  });

  it("ignores malformed frames", () => {
    const restore = withFakeSocket();
    const robot = createWebSocketRobot("ws://robot");
    const listener = vi.fn();
    robot.onEvent(listener);
    FakeSocket.last!.onmessage?.({ data: "not json" });
    expect(listener).not.toHaveBeenCalled();
    restore();
  });
});
