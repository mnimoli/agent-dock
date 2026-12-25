import { describe, expect, it } from "vitest";
import { AdapterRegistry } from "../src/core/registry.js";
import { collectDoctorReport, formatDoctorReport } from "../src/core/doctor.js";
import { defineAdapter } from "../src/adapters/define.js";
import { createFakeAppContext } from "./helpers.js";

describe("AdapterRegistry", () => {
  it("registers, lists, and requires adapters", () => {
    const adapter = defineAdapter({
      id: "codex",
      name: "Codex",
      binaries: ["codex"],
      officialCommand: () => null,
    });
    const registry = new AdapterRegistry([adapter]);
    expect(registry.ids()).toEqual(["codex"]);
    expect(registry.get("codex")).toBe(adapter);
    expect(registry.require("codex")).toBe(adapter);
    expect(() => registry.require("nope")).toThrow(/Unknown agent "nope". Available: codex/);
  });
});

describe("doctor", () => {
  it("reports runtime tools, missing agents, and a formatted summary", async () => {
    const { ctx } = createFakeAppContext({
      binaries: { npm: "/usr/bin/npm" },
      env: { PATH: "/nonexistent", LANG: "en_US.UTF-8" },
      extraPaths: [],
      homeDir: "/tmp/agentdock-doctor-home",
    });
    const registry = new AdapterRegistry([
      defineAdapter({
        id: "codex",
        name: "Codex",
        binaries: ["codex"],
        officialCommand: () => null,
      }),
    ]);
    const report = await collectDoctorReport(ctx, registry);
    expect(report.runtime.find((item) => item.label === "npm")?.ok).toBe(true);
    expect(report.runtime.find((item) => item.label === "curl")?.ok).toBe(false);
    expect(report.agents).toEqual([
      expect.objectContaining({ id: "codex", status: "missing" }),
    ]);
    const text = formatDoctorReport(ctx, report);
    expect(text).toContain("AgentDock doctor");
    expect(text).toContain("codex");
    expect(text).toContain("missing");
  });
});
