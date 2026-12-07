import type { Command, CommandName } from "./protocol";
import type { RobotClient, RobotEvent } from "./client";
import { clampSpeed } from "./mock";

// Robotul e legat prin cablu USB: aplicatia trimite comenzile pe /api/robot/cmd,
// serverul le scrie pe portul serial al ESP32.
export function createBridgeRobot(): RobotClient {
  const listeners = new Set<(event: RobotEvent) => void>();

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
      robot.lastCommand = { name, args: safeArgs } as Command;
      if (name === "speak" || name === "setSpeed") return;

      void fetch("/api/robot/cmd", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name, args: safeArgs }),
      }).catch(() => {
        // robotul nu e conectat; comenzile urmatoare vor incerca din nou
      });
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
