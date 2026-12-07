import type { Command, CommandName } from "./protocol";
import { validateCommand } from "./protocol";
import type { RobotClient, RobotEvent } from "./client";

export function createMockRobot(): RobotClient {
  let last: Command | null = null;
  let counter = 0;
  const listeners = new Set<(event: RobotEvent) => void>();
  const statusListeners = new Set<(status: "simulator") => void>();

  const emit = (event: RobotEvent) => listeners.forEach((listener) => listener(event));

  const robot: RobotClient = {
    kind: "simulator",
    status: "simulator",
    lastCommand: null,
    send(name: CommandName, args: Record<string, unknown> = {}) {
      const command = validateCommand(name, args);
      if (!command) return null;
      last = command;
      robot.lastCommand = last;
      counter += 1;
      const id = `sim-${counter}`;
      emit({ name: "ack", args: { id } });
      return id;
    },
    onEvent(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    onStatus(listener) { statusListeners.add(listener); listener("simulator"); return () => statusListeners.delete(listener); },
    close() { listeners.clear(); statusListeners.clear(); },
  };

  return robot;
}
