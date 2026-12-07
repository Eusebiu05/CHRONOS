export const COMMAND_NAMES = ["move", "spin", "stop", "speak", "setSpeed"] as const;
export const EVENT_NAMES = ["telemetry", "ack"] as const;
export const SPEED_MIN = 0;
export const SPEED_MAX = 255;

export type CommandName = (typeof COMMAND_NAMES)[number];
export type Command = { name: CommandName; args: Record<string, unknown> };

const DIRECTIONS = ["fwd", "back", "left", "right"] as const;
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const isNumberIn = (value: unknown, min: number, max: number) =>
  typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;

/** Accepta doar comenzile si campurile definite in chronos-robot/protocol.json. */
export function validateCommand(name: string, input: unknown): Command | null {
  if (!COMMAND_NAMES.includes(name as CommandName) || !isRecord(input)) return null;
  const args = input;

  if (name === "stop") return { name, args: {} };
  if (name === "move") {
    if (!DIRECTIONS.includes(args.dir as (typeof DIRECTIONS)[number])) return null;
    if (!isNumberIn(args.speed, SPEED_MIN, SPEED_MAX)) return null;
    const ms = args.ms === undefined ? 400 : args.ms;
    if (!isNumberIn(ms, 0, 60_000)) return null;
    return { name, args: { dir: args.dir, speed: Math.round(args.speed as number), ms: Math.round(ms as number) } };
  }
  if (name === "spin") {
    if (!isNumberIn(args.deg, -3600, 3600) || !isNumberIn(args.speed, SPEED_MIN, SPEED_MAX)) return null;
    return { name, args: { deg: Math.round(args.deg as number), speed: Math.round(args.speed as number) } };
  }
  if (name === "setSpeed") {
    if (!isNumberIn(args.value, SPEED_MIN, SPEED_MAX)) return null;
    return { name, args: { value: Math.round(args.value as number) } };
  }
  if (name === "speak") {
    if (typeof args.text !== "string" || args.text.length === 0) return null;
    return { name, args: { text: args.text.slice(0, 200) } };
  }
  return null;
}
