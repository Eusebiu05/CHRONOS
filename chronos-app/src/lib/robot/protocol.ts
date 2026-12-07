export const COMMAND_NAMES = ["move", "spin", "stop", "speak", "setSpeed", "beat"] as const;
export const EVENT_NAMES = ["telemetry", "ack"] as const;
export const SPEED_MIN = 0;
export const SPEED_MAX = 255;

export type CommandName = (typeof COMMAND_NAMES)[number];
export type Command = { name: CommandName; args: Record<string, unknown> };
