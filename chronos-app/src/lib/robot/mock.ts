import { SPEED_MAX, SPEED_MIN, type Command, type CommandName } from "./protocol";
import type { RobotClient, RobotEvent } from "./client";

export const clampSpeed = (value: number) =>
  Math.min(SPEED_MAX, Math.max(SPEED_MIN, Math.round(value)));

const stateFor = (command: Command | null) => {
  if (!command) return "idle" as const;
  if (command.name === "speak") return "speaking" as const;
  if (command.name === "move" || command.name === "spin") return "moving" as const;
  return "idle" as const;
};

export function createMockRobot(): RobotClient {
  let last: Command | null = null;
  const listeners = new Set<(event: RobotEvent) => void>();
  let timer: ReturnType<typeof setInterval> | null = null;

  const emit = (event: RobotEvent) => listeners.forEach((listener) => listener(event));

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
      last = { name, args: safeArgs };
      robot.lastCommand = last;
    },
    onEvent(listener) {
      listeners.add(listener);
      if (!timer) {
        timer = setInterval(() => {
          emit({
            name: "telemetry",
            args: { distanceCm: 20 + Math.floor(Math.random() * 180), state: stateFor(last) },
          });
        }, 2000);
      }
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && timer) {
          clearInterval(timer);
          timer = null;
        }
      };
    },
  };

  return robot;
}
