import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { COMMAND_NAMES, EVENT_NAMES } from "./protocol";

const contract = JSON.parse(
  readFileSync(new URL("../../../../chronos-robot/protocol.json", import.meta.url), "utf8"),
);

describe("robot protocol", () => {
  it("app and contract expose the same commands", () => {
    expect([...COMMAND_NAMES].sort()).toEqual(Object.keys(contract.commands).sort());
  });

  it("app and contract expose the same events", () => {
    expect([...EVENT_NAMES].sort()).toEqual(Object.keys(contract.events).sort());
  });
});
