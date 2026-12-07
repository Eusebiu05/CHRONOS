import type { Command, CommandName } from "./protocol";

export type RobotEvent =
  | { name: "telemetry"; args: { distanceCm: number; state: "idle" | "moving" | "speaking" } }
  | { name: "ack"; args: { id: string } };

export type RobotStatus = "simulator" | "connecting" | "connected" | "offline";

export type RobotClient = {
  readonly kind: "simulator" | "physical";
  readonly status: RobotStatus;
  send(name: CommandName, args?: Record<string, unknown>): string | null;
  onEvent(listener: (event: RobotEvent) => void): () => void;
  onStatus(listener: (status: RobotStatus) => void): () => void;
  close(): void;
  lastCommand: Command | null;
};
