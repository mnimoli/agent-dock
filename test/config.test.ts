import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { applyRememberedVia, loadConfig, rememberedVia, resolveRuntimeLang, setAgentVia } from "../src/core/config.js";

describe("config", () => {
  it("loads lang and extraPaths from TOML", () => {
    const cfg = loadConfig(
      "/tmp/unused.toml",
      `
lang = "zh"
extraPaths = ["/opt/bins"]

[agents.codex]
via = "official"
`,
    );
    expect(cfg).toEqual({
      lang: "zh",
      extraPaths: ["/opt/bins"],
      agents: { codex: { via: "official" } },
    });
    expect(rememberedVia(cfg, "codex")).toBe("official");
  });

  it("ignores leftover defaultAgent keys in existing TOML", () => {
    const cfg = loadConfig(
      "/tmp/unused.toml",
      `
lang = "en"
defaultAgent = "claude"
`,
    );
    expect(cfg).toEqual({ lang: "en" });
  });

  it("persists and clears the chosen install via", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "agentdock-config-"));
    const filePath = path.join(dir, "config.toml");
    try {
      setAgentVia("claude", "npm", filePath);
      expect(loadConfig(filePath).agents).toEqual({ claude: { via: "npm" } });
      setAgentVia("claude", "official", filePath);
      expect(rememberedVia(loadConfig(filePath), "claude")).toBe("official");
      setAgentVia("claude", undefined, filePath);
      expect(loadConfig(filePath).agents).toBeUndefined();
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("prefers AGENTDOCK_LANG over config and locale", () => {
    expect(resolveRuntimeLang({ lang: "en" }, { AGENTDOCK_LANG: "zh", LANG: "en_US.UTF-8" })).toBe("zh");
    expect(resolveRuntimeLang({ lang: "zh" }, { LANG: "en_US.UTF-8" })).toBe("zh");
    expect(resolveRuntimeLang({}, { LANG: "en_US.UTF-8" })).toBe("en");
    expect(resolveRuntimeLang({}, { LC_ALL: "zh_CN.UTF-8", LANG: "en_US.UTF-8" })).toBe("zh");
  });

  it("stamps remembered install via onto detected rows except missing ones", () => {
    const config = { agents: { claude: { via: "official" as const } } };
    expect(
      applyRememberedVia(config, {
        id: "claude",
        name: "Claude Code",
        status: "ready",
        channel: "npm",
        binaryPath: "/home/me/.nvm/bin/claude",
      }).installVia,
    ).toBe("official");
    expect(
      applyRememberedVia(config, {
        id: "claude",
        name: "Claude Code",
        status: "missing",
        channel: "unknown",
      }).installVia,
    ).toBeUndefined();
  });
});
