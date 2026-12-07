import type { Command, CommandName } from "./protocol";
import type { RobotClient, RobotEvent } from "./client";
import { clampSpeed } from "./mock";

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
  const listeners = new Set<(event: RobotEvent) => void>();

  const connect = () => {
    // doar adrese ws:// sau wss://, si numai in browser
    if (typeof WebSocket === "undefined" || !/^wss?:\/\//i.test(url)) return;
    if (socket) {
      const previous = socket;
      socket = null;
      previous.onclose = null;
      try {
        previous.close();
      } catch {
        // already closed
      }
    }
    socket = new WebSocket(url);
    socket.onclose = () => {
      socket = null;
      setTimeout(connect, RETRY_MS);
    };
    socket.onmessage = (event) => {
      let frame: Partial<Envelope>;
      try {
        frame = JSON.parse(event.data as string) as Partial<Envelope>;
      } catch {
        return;
      }
      if (frame.type !== "event" || typeof frame.name !== "string") return;
      const payload = {
        name: frame.name as RobotEvent["name"],
        args: (frame.args ?? {}) as RobotEvent["args"],
      } as RobotEvent;
      listeners.forEach((listener) => listener(payload));
    };
  };

  connect();

  const robot: RobotClient = {
    lastCommand: null,
    send(name: CommandName, args: Record<string, unknown> = {}) {
      const safeArgs = { ...args };
      if ((name === "move" || name === "setSpeed") && typeof safeArgs.speed === "number") {
        safeArgs.speed = clampSpeed(safeArgs.speed);
      }
      if (name === "setSpeed" && typeof safeArgs.value === "number") {
        safeArgs.value = clampSpeed(safeArgs.value);
      }
      const command: Command = { name, args: safeArgs };
      robot.lastCommand = command;

      if (!socket || socket.readyState !== 1) return;
      counter += 1;
      const envelope: Envelope = {
        v: 1,
        id: `c-${counter}`,
        type: "cmd",
        name,
        args: safeArgs,
      };
      socket.send(JSON.stringify(envelope));
    },
    onEvent(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };

  return robot;
}
