import { describe, expect, it, vi } from "vitest";
import { createWebSocketRobot } from "./ws";

class FakeSocket {
  static last: FakeSocket | null = null;
  static OPEN = 1;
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
    const robot = createWebSocketRobot("ws://192.168.0.10:81");
    expect(FakeSocket.last?.url).toBe("ws://192.168.0.10:81");
    expect(robot.status).toBe("connecting");
    robot.close();
    restore();
  });

  it("sends a versioned command envelope", () => {
    const restore = withFakeSocket();
    const robot = createWebSocketRobot("ws://robot");
    FakeSocket.last!.onopen?.();
    const id = robot.send("move", { dir: "fwd", speed: 200, ms: 400 });
    const frame = JSON.parse(FakeSocket.last!.sent[0]);
    expect(frame).toMatchObject({
      v: 1,
      type: "cmd",
      name: "move",
      args: { dir: "fwd", speed: 200, ms: 400 },
    });
    expect(frame.id).toBe(id);
    robot.close();
    restore();
  });

  it("accepts telemetry and acknowledgements only in versioned event frames", () => {
    const restore = withFakeSocket();
    const robot = createWebSocketRobot("ws://robot");
    const listener = vi.fn();
    robot.onEvent(listener);
    FakeSocket.last!.onopen?.();
    const commandId = robot.send("stop");
    const frameId = `evt-${commandId}`;
    FakeSocket.last!.onmessage?.({
      data: JSON.stringify({ v: 1, id: frameId, type: "event", name: "telemetry", args: { distanceCm: 42, state: "idle" } }),
    });
    FakeSocket.last!.onmessage?.({
      data: JSON.stringify({ v: 1, id: frameId, type: "event", name: "ack", args: { id: commandId } }),
    });
    expect(listener).toHaveBeenCalledWith({
      name: "telemetry",
      args: { distanceCm: 42, state: "idle" },
    });
    expect(listener).toHaveBeenCalledWith({ name: "ack", args: { id: commandId } });
    robot.close();
    restore();
  });

  it("ignores malformed frames", () => {
    const restore = withFakeSocket();
    const robot = createWebSocketRobot("ws://robot");
    const listener = vi.fn();
    robot.onEvent(listener);
    FakeSocket.last!.onmessage?.({ data: "not json" });
    FakeSocket.last!.onmessage?.({ data: JSON.stringify({ type: "event", name: "telemetry", args: { distanceCm: 12, state: "idle" } }) });
    expect(listener).not.toHaveBeenCalled();
    robot.close();
    restore();
  });

  it("refuses invalid commands and waits for a connected physical link", () => {
    const restore = withFakeSocket();
    const robot = createWebSocketRobot("ws://robot");
    expect(robot.send("move", { dir: "fwd", speed: 100 })).toBeNull();
    FakeSocket.last!.onopen?.();
    expect(robot.send("move", { dir: "unknown", speed: 100, ms: 200 })).toBeNull();
    expect(FakeSocket.last!.sent).toHaveLength(0);
    robot.close();
    restore();
  });
});
