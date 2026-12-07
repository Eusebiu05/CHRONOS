import type { Command, CommandName } from "./protocol";

export type RobotEvent =
  | { name: "telemetry"; args: { distanceCm: number; state: "idle" | "moving" | "speaking" } }
  | { name: "ack"; args: { id: string } };

export type RobotClient = {
  send(name: CommandName, args?: Record<string, unknown>): void;
  onEvent(listener: (event: RobotEvent) => void): () => void;
  lastCommand: Command | null;
};
