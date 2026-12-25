import { describe, expect, it } from "vitest";
import { createAppContext, createPlatformCtx } from "../src/core/context.js";
import { defaultSearchDirs } from "../src/platform/paths.js";

describe("createPlatformCtx", () => {
  it("keeps user extraPaths ahead of default search dirs and does not duplicate", () => {
    const homeDir = "/tmp/agentdock-platform-home";
    const env = { PATH: "/usr/bin" };
    const ctx = createPlatformCtx({
      homeDir,
      env,
      extraPaths: ["/opt/my-bins", "/opt/my-bins"],
      which: () => undefined,
      exec: async () => ({ stdout: "", stderr: "", exitCode: 0 }),
    });
    const localBin = defaultSearchDirs(homeDir, env, false).find((dir) => dir.endsWith("/.local/bin"));
    expect(localBin).toBeDefined();
    expect(ctx.extraPaths[0]).toBe("/opt/my-bins");
    expect(ctx.extraPaths.filter((dir) => dir === "/opt/my-bins")).toHaveLength(1);
    expect(ctx.extraPaths).toContain(localBin);
  });
});

describe("createAppContext", () => {
  it("injects config extraPaths once, then default search dirs", () => {
    const homeDir = "/tmp/agentdock-app-home";
    const env = { PATH: "/usr/bin", LANG: "en_US.UTF-8" };
    const ctx = createAppContext({
      homeDir,
      env,
      config: { lang: "zh", extraPaths: ["/opt/cfg-bins"] },
      extraPaths: ["/opt/override-bins"],
      which: () => undefined,
      exec: async () => ({ stdout: "", stderr: "", exitCode: 0 }),
    });
    expect(ctx.lang).toBe("zh");
    expect(ctx.messages.title).toContain("代理坞");
    expect(ctx.extraPaths[0]).toBe("/opt/cfg-bins");
    expect(ctx.extraPaths[1]).toBe("/opt/override-bins");
    expect(ctx.extraPaths.filter((dir) => dir === "/opt/cfg-bins")).toHaveLength(1);
    expect(ctx.extraPaths.some((dir) => dir.endsWith("/.local/bin"))).toBe(true);
  });

  it("does not drop default search dirs when config extraPaths is empty", () => {
    const homeDir = "/tmp/agentdock-empty-extras";
    const ctx = createAppContext({
      homeDir,
      env: { PATH: "/usr/bin" },
      config: {},
      which: () => undefined,
      exec: async () => ({ stdout: "", stderr: "", exitCode: 0 }),
    });
    expect(ctx.extraPaths.some((dir) => dir.endsWith("/.local/bin"))).toBe(true);
  });
});
