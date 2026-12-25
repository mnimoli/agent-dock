import { describe, expect, it } from "vitest";
import { resolveLaunch } from "../src/core/launcher.js";
import type { DetectResult } from "../src/core/types.js";

const ready: DetectResult = {
  id: "claude",
  name: "Claude Code",
  status: "ready",
  binaryPath: "/usr/bin/claude",
  channel: "native",
  version: "2.0.0",
};

describe("resolveLaunch", () => {
  it("forwards extra arguments and cwd unchanged", () => {
    const plan = resolveLaunch(ready, ["--resume", "abc"], "/work/project");
    expect(plan).toEqual({
      bin: "/usr/bin/claude",
      args: ["--resume", "abc"],
      cwd: "/work/project",
    });
  });

  it("rejects missing binaries", () => {
    expect(() =>
      resolveLaunch({ ...ready, status: "missing", binaryPath: undefined }, [], "/tmp"),
    ).toThrow(/binary not found/);
  });
});
