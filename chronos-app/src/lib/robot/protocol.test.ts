import { describe, expect, it } from "vitest";
import { validateCommand } from "./protocol";

describe("robot command validation", () => {
  it("keeps only fields and ranges from the shared protocol", () => {
    expect(validateCommand("move", { dir: "fwd", speed: 101, ms: 250, arbitrary: true })).toEqual({
      name: "move",
      args: { dir: "fwd", speed: 101, ms: 250 },
    });
  });

  it("rejects out-of-range movement and unapproved command names", () => {
    expect(validateCommand("move", { dir: "fwd", speed: 256, ms: 200 })).toBeNull();
    expect(validateCommand("runAI", { motor1: 1 })).toBeNull();
  });

  it("bounds speaker text to the protocol limit", () => {
    const command = validateCommand("speak", { text: "a".repeat(240) });
    expect(command?.args.text).toHaveLength(200);
  });
});
