import { validateCommand, type CommandName } from "./protocol";
import type { RobotClient, RobotEvent, RobotStatus } from "./client";

type Envelope = {
  v: 1;
  id: string;
  type: "cmd" | "event";
  name: string;
  args: Record<string, unknown>;
};

const RETRY_MS = 2000;

export function createWebSocketRobot(url: string): RobotClient {
  let socket: WebSocket | null = null;
  let counter = 0;
  let state: RobotStatus = "connecting";
  let stopped = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  const pending = new Set<string>();
  const listeners = new Set<(event: RobotEvent) => void>();
  const statusListeners = new Set<(status: RobotStatus) => void>();

  const setStatus = (next: RobotStatus) => {
    if (state === next) return;
    state = next;
    statusListeners.forEach((listener) => listener(next));
  };

  const connect = () => {
    if (stopped) return;
    setStatus("connecting");
    try {
      socket = new WebSocket(url);
    } catch {
      socket = null;
      setStatus("offline");
      retryTimer = setTimeout(connect, RETRY_MS);
      return;
    }
    const activeSocket = socket;
    activeSocket.onopen = () => setStatus("connected");
    activeSocket.onclose = () => {
      if (socket === activeSocket) socket = null;
      pending.clear();
      setStatus("offline");
      if (!stopped) retryTimer = setTimeout(connect, RETRY_MS);
    };
    activeSocket.onerror = () => activeSocket.close();
    activeSocket.onmessage = (event) => {
      let frame: unknown;
      try {
        frame = JSON.parse(event.data as string) as unknown;
      } catch {
        return;
      }
      if (!isEnvelope(frame) || frame.type !== "event") return;
      const payload = parseRobotEvent(frame);
      if (!payload) return;
      if (payload.name === "ack" && !pending.delete(payload.args.id)) return;
      listeners.forEach((listener) => listener(payload));
    };
  };

  connect();

  const robot: RobotClient = {
    kind: "physical",
    get status() { return state; },
    lastCommand: null,
    send(name: CommandName, args: Record<string, unknown> = {}) {
      const command = validateCommand(name, args);
      if (!command || !socket || socket.readyState !== WebSocket.OPEN || state !== "connected") return null;
      counter += 1;
      const envelope: Envelope = {
        v: 1,
        id: `c-${counter}`,
        type: "cmd",
        name: command.name,
        args: command.args,
      };
      socket.send(JSON.stringify(envelope));
      robot.lastCommand = command;
      pending.add(envelope.id);
      return envelope.id;
    },
    onEvent(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    onStatus(listener) {
      statusListeners.add(listener);
      listener(state);
      return () => statusListeners.delete(listener);
    },
    close() {
      stopped = true;
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = null;
      pending.clear();
      const current = socket;
      socket = null;
      current?.close();
      setStatus("offline");
      listeners.clear();
      statusListeners.clear();
    },
  };

  return robot;
}

function isEnvelope(value: unknown): value is Envelope {
  if (typeof value !== "object" || value === null) return false;
  const frame = value as Partial<Envelope>;
  return frame.v === 1 && typeof frame.id === "string" && frame.type === "event" &&
    typeof frame.name === "string" && typeof frame.args === "object" && frame.args !== null;
}

function parseRobotEvent(frame: Envelope): RobotEvent | null {
  if (frame.name === "ack") {
    const id = (frame.args as { id?: unknown }).id;
    return typeof id === "string" ? { name: "ack", args: { id } } : null;
  }
  if (frame.name === "telemetry") {
    const args = frame.args as { distanceCm?: unknown; state?: unknown };
    if (typeof args.distanceCm !== "number" || !Number.isFinite(args.distanceCm) || args.distanceCm < 0) return null;
    if (args.state !== "idle" && args.state !== "moving" && args.state !== "speaking") return null;
    return { name: "telemetry", args: { distanceCm: args.distanceCm, state: args.state } };
  }
  return null;
}
