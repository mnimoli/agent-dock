import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { claudeAdapter } from "../src/adapters/claude.js";
import { codexAdapter } from "../src/adapters/codex.js";
import { opencodeAdapter } from "../src/adapters/opencode.js";
import {
  installAdapter,
  inspectRemoteScript,
  listInstallMethods,
  previewInstall,
  previewUninstall,
  previewUpdate,
  uninstallAdapter,
  updateAdapter,
} from "../src/core/installer.js";
import { inferChannel } from "../src/core/detector.js";
import { createFakeCtx } from "./helpers.js";

describe("adapter official commands", () => {
  it("uses unix install scripts when curl is available", () => {
    const { ctx } = createFakeCtx({
      binaries: { curl: "/usr/bin/curl" },
    });
    expect(codexAdapter.officialCommand(ctx, "install")?.display).toContain(
      "https://chatgpt.com/codex/install.sh",
    );
    expect(claudeAdapter.officialCommand(ctx, "install")?.display).toContain(
      "https://claude.ai/install.sh",
    );
    expect(opencodeAdapter.officialCommand(ctx, "install")?.display).toContain(
      "https://opencode.ai/install",
    );
  });

  it("returns null on unix when curl is missing so npm can be used", () => {
    const { ctx } = createFakeCtx({ binaries: {} });
    expect(codexAdapter.officialCommand(ctx, "install")).toBeNull();
  });

  it("uses PowerShell installers on native Windows", () => {
    const { ctx } = createFakeCtx({
      isWindows: true,
      isWsl: false,
      binaries: { powershell: "C:\\\\Windows\\\\System32\\\\WindowsPowerShell\\\\v1.0\\\\powershell.exe" },
    });
    expect(codexAdapter.officialCommand(ctx, "install")?.file).toBe("powershell");
    expect(claudeAdapter.officialCommand(ctx, "install")?.display).toContain("install.ps1");
  });
});

describe("install and update channels", () => {
  it("prefers npm for Codex and Claude, official script for OpenCode", () => {
    const both = createFakeCtx({ binaries: { curl: "/usr/bin/curl", npm: "/usr/bin/npm" } }).ctx;
    expect(previewInstall(codexAdapter, both)?.via).toBe("npm");
    expect(previewInstall(codexAdapter, both)?.command.display).toBe("npm install -g @openai/codex");
    expect(previewInstall(claudeAdapter, both)?.via).toBe("npm");
    expect(previewInstall(claudeAdapter, both)?.command.display).toBe(
      "npm install -g @anthropic-ai/claude-code",
    );
    expect(previewInstall(opencodeAdapter, both)?.via).toBe("official");
  });

  it("lists both install commands so the user can pick one", () => {
    const both = createFakeCtx({ binaries: { curl: "/usr/bin/curl", npm: "/usr/bin/npm" } }).ctx;
    expect(listInstallMethods(codexAdapter, both).map((method) => method.via)).toEqual(["npm", "official"]);
    expect(listInstallMethods(opencodeAdapter, both).map((method) => method.via)).toEqual(["official", "npm"]);
  });

  it("falls back to npm for OpenCode when curl is missing", () => {
    const npmOnly = createFakeCtx({ binaries: { npm: "/usr/bin/npm" } }).ctx;
    const fallback = previewInstall(opencodeAdapter, npmOnly);
    expect(fallback?.via).toBe("npm");
    expect(fallback?.command.display).toBe("npm install -g opencode-ai");
  });

  it("updates npm-channel installs with npm, not the official script", async () => {
    const { ctx } = createFakeCtx({
      binaries: { npm: "/usr/bin/npm", curl: "/usr/bin/curl" },
    });
    const binaryPath = "/home/me/.nvm/versions/node/v22.0.0/bin/codex";
    expect(inferChannel(binaryPath)).toBe("npm");

    const preview = previewUpdate(codexAdapter, ctx, "npm");
    expect(preview?.via).toBe("npm");
    expect(preview?.command.display).toBe("npm install -g @openai/codex@latest");
  });

  it("locks update and uninstall to the remembered install command", () => {
    const { ctx } = createFakeCtx({
      binaries: { npm: "/usr/bin/npm", curl: "/usr/bin/curl" },
    });
    expect(previewUpdate(codexAdapter, ctx, "npm", "official")?.via).toBe("official");
    expect(previewUpdate(codexAdapter, ctx, "native", "npm")?.command.display).toBe(
      "npm install -g @openai/codex@latest",
    );
    expect(
      previewUninstall(
        opencodeAdapter,
        ctx,
        { status: "ready", channel: "native", binaryPath: "/home/me/.opencode/bin/opencode" },
        "npm",
      )?.command.display,
    ).toBe("npm uninstall -g opencode-ai");
    expect(
      previewUninstall(
        codexAdapter,
        ctx,
        { status: "ready", channel: "npm", binaryPath: "/home/me/.nvm/versions/node/v22.0.0/bin/codex" },
        "official",
      )?.via,
    ).toBe("file");
  });

  it("installs Codex with npm and does not curl the official script", async () => {
    const recorded: Array<[string, string | undefined]> = [];
    const { ctx, calls } = createFakeCtx({
      binaries: { curl: "/usr/bin/curl", npm: "/usr/bin/npm" },
      confirm: async () => true,
      execImpl: async (file, args = []) => {
        calls.push({ file, args });
        return { stdout: "", stderr: "", exitCode: 0 };
      },
    });
    await installAdapter(codexAdapter, {
      ...ctx,
      recordVia: (id, via) => {
        recorded.push([id, via]);
      },
    });
    expect(calls.some((call) => call.file === "npm")).toBe(true);
    expect(calls.some((call) => call.file === "curl")).toBe(false);
    expect(recorded).toEqual([["codex", "npm"]]);
  });

  it("downloads the official OpenCode script, validates it, then runs without sudo", async () => {
    const { ctx, calls } = createFakeCtx({
      binaries: { curl: "/usr/bin/curl" },
      confirm: async () => true,
      execImpl: async (file, args = []) => {
        calls.push({ file, args });
        if (file === "curl") {
          return { stdout: "#!/bin/sh\necho installed\n", stderr: "", exitCode: 0 };
        }
        return { stdout: "", stderr: "", exitCode: 0 };
      },
    });
    await installAdapter(opencodeAdapter, ctx);
    expect(calls[0]?.file).toBe("curl");
    expect(calls[0]?.args.join(" ")).toContain("https://opencode.ai/install");
    expect(calls[1]?.file).toBe("bash");
    expect(calls.map((call) => [call.file, ...call.args].join(" ")).join("\n")).not.toContain("sudo");
  });

  it("aborts when the user declines", async () => {
    const { ctx, calls } = createFakeCtx({
      binaries: { curl: "/usr/bin/curl", npm: "/usr/bin/npm" },
      confirm: async () => false,
    });
    await expect(installAdapter(codexAdapter, ctx)).rejects.toThrow(/cancelled/i);
    expect(calls).toEqual([]);
  });

  it("skipConfirm still prints and runs the command", async () => {
    const { ctx, calls } = createFakeCtx({
      binaries: { curl: "/usr/bin/curl" },
      confirm: async () => false,
      execImpl: async (file, args = []) => {
        calls.push({ file, args });
        if (file === "curl") {
          return { stdout: "#!/bin/sh\necho installed\n", stderr: "", exitCode: 0 };
        }
        return { stdout: "", stderr: "", exitCode: 0 };
      },
    });
    await installAdapter(opencodeAdapter, { ...ctx, skipConfirm: true });
    expect(calls.some((call) => call.file === "curl")).toBe(true);
    expect(calls.some((call) => call.file === "bash")).toBe(true);
  });

  it("installs with an explicit via and does not fall back", async () => {
    const logs: string[] = [];
    const { ctx, calls } = createFakeCtx({
      binaries: { curl: "/usr/bin/curl", npm: "/usr/bin/npm" },
      confirm: async () => true,
      log: (message) => logs.push(message),
      execImpl: async (file, args = []) => {
        calls.push({ file, args });
        if (file === "curl") {
          return {
            stdout: "<!DOCTYPE html><title>App unavailable in region</title>",
            stderr: "",
            exitCode: 0,
          };
        }
        return { stdout: "", stderr: "", exitCode: 0 };
      },
    });
    await expect(installAdapter(opencodeAdapter, { ...ctx, via: "official" })).rejects.toThrow(/web page|网页/);
    expect(calls.some((call) => call.file === "npm")).toBe(false);
    expect(logs.some((line) => /Falling back to npm|改为使用 npm/.test(line))).toBe(false);
  });

  it("installs Codex with the official script when via is official", async () => {
    const { ctx, calls } = createFakeCtx({
      binaries: { curl: "/usr/bin/curl", npm: "/usr/bin/npm" },
      confirm: async () => true,
      execImpl: async (file, args = []) => {
        calls.push({ file, args });
        if (file === "curl") {
          return { stdout: "#!/bin/sh\necho installed\n", stderr: "", exitCode: 0 };
        }
        return { stdout: "", stderr: "", exitCode: 0 };
      },
    });
    await installAdapter(codexAdapter, { ...ctx, via: "official" });
    expect(calls.some((call) => call.file === "curl")).toBe(true);
    expect(calls.some((call) => call.file === "npm")).toBe(false);
  });

  it("does not pipe HTML to the shell and falls back to npm for OpenCode", async () => {
    const logs: string[] = [];
    const { ctx, calls } = createFakeCtx({
      binaries: { curl: "/usr/bin/curl", npm: "/usr/bin/npm" },
      confirm: async () => true,
      log: (message) => logs.push(message),
      execImpl: async (file, args = []) => {
        calls.push({ file, args });
        if (file === "curl") {
          return {
            stdout: "<!DOCTYPE html><title>App unavailable in region</title>",
            stderr: "",
            exitCode: 0,
          };
        }
        return { stdout: "", stderr: "", exitCode: 0 };
      },
    });
    await installAdapter(opencodeAdapter, ctx);
    expect(calls.some((call) => call.file === "bash" || call.file === "sh")).toBe(false);
    expect(calls.some((call) => call.file === "npm")).toBe(true);
    expect(logs.some((line) => /web page|网页/.test(line))).toBe(true);
    expect(logs.some((line) => /Falling back to npm|改为使用 npm/.test(line))).toBe(true);
  });
});

describe("inspectRemoteScript", () => {
  it("rejects geo-blocked HTML and empty downloads", () => {
    expect(
      inspectRemoteScript("<!DOCTYPE html><!-- Last Published --><html><title>App unavailable in region</title>"),
    ).toBe("html");
    expect(inspectRemoteScript("")).toBe("empty");
    expect(inspectRemoteScript("#!/bin/sh\necho ok\n")).toBeNull();
  });
});

describe("uninstall", () => {
  const detected = (binaryPath: string, channel: "npm" | "native" | "brew" | "unknown" = "npm") => ({
    status: "ready" as const,
    channel,
    binaryPath,
  });

  it("uses npm uninstall for npm-channel agents", () => {
    const { ctx } = createFakeCtx({ binaries: { npm: "/usr/bin/npm" } });
    const preview = previewUninstall(
      claudeAdapter,
      ctx,
      detected("/home/me/.nvm/versions/node/v24.18.0/bin/claude", "npm"),
    );
    expect(preview?.via).toBe("npm");
    expect(preview?.command.display).toBe("npm uninstall -g @anthropic-ai/claude-code");
  });

  it("removes native binaries with rm and refuses system paths", () => {
    const { ctx } = createFakeCtx({ binaries: {} });
    const native = previewUninstall(
      opencodeAdapter,
      ctx,
      detected("/home/me/.opencode/bin/opencode", "native"),
    );
    expect(native?.via).toBe("file");
    expect(native?.command.display).toBe("rm -f /home/me/.opencode/bin/opencode");
    expect(previewUninstall(opencodeAdapter, ctx, detected("/usr/bin/opencode", "unknown"))).toBeNull();
  });

  it("uses brew uninstall for Homebrew installs", () => {
    const { ctx } = createFakeCtx({ binaries: { brew: "/opt/homebrew/bin/brew" } });
    const preview = previewUninstall(codexAdapter, ctx, detected("/opt/homebrew/bin/codex", "brew"));
    expect(preview?.via).toBe("brew");
    expect(preview?.command.display).toBe("brew uninstall codex");
  });

  it("uses ctx.lang for installer messages instead of only LANG", async () => {
    const { ctx } = createFakeCtx({
      binaries: {},
      env: { LANG: "en_US.UTF-8", PATH: "/nonexistent" },
    });
    await expect(uninstallAdapter(codexAdapter, { ...ctx, lang: "zh", skipConfirm: true })).rejects.toThrow(
      /尚未安装/,
    );
  });

  it("skips update when the installed version already matches latest", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "agentdock-update-latest-"));
    const binDir = path.join(dir, "bin");
    await mkdir(binDir, { recursive: true });
    const binaryPath = path.join(binDir, "codex");
    await writeFile(binaryPath, "#!/bin/sh\necho 1.2.3\n");
    await chmod(binaryPath, 0o755);
    const logs: string[] = [];
    try {
      const { ctx, calls } = createFakeCtx({
        extraPaths: [binDir],
        env: { PATH: binDir },
        log: (message) => logs.push(message),
        execImpl: async (file, args = []) => {
          calls.push({ file, args });
          if (file === binaryPath) {
            return { stdout: "1.2.3", stderr: "", exitCode: 0 };
          }
          return { stdout: "", stderr: "", exitCode: 0 };
        },
      });
      await updateAdapter(codexAdapter, {
        ...ctx,
        skipConfirm: true,
        checkLatest: true,
        fetchImpl: async () => new Response(JSON.stringify({ version: "1.2.3" }), { status: 200 }),
      });
      expect(calls.some((call) => call.file === "npm")).toBe(false);
      expect(logs.some((line) => /codex is already at 1.2.3/.test(line))).toBe(true);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("records the update channel after a successful npm update", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "agentdock-update-record-"));
    const binDir = path.join(dir, "bin");
    await mkdir(binDir, { recursive: true });
    const binaryPath = path.join(binDir, "codex");
    await writeFile(binaryPath, "#!/bin/sh\necho 1.0.0\n");
    await chmod(binaryPath, 0o755);
    const recorded: Array<[string, string | undefined]> = [];
    try {
      const { ctx, calls } = createFakeCtx({
        extraPaths: [binDir],
        env: { PATH: binDir },
        binaries: { npm: "/usr/bin/npm" },
        execImpl: async (file, args = []) => {
          calls.push({ file, args });
          if (file === binaryPath) {
            return { stdout: "1.0.0", stderr: "", exitCode: 0 };
          }
          return { stdout: "", stderr: "", exitCode: 0 };
        },
      });
      await updateAdapter(codexAdapter, {
        ...ctx,
        skipConfirm: true,
        checkLatest: true,
        rememberedVia: "npm",
        recordVia: (id, via) => {
          recorded.push([id, via]);
        },
        fetchImpl: async () => new Response(JSON.stringify({ version: "1.2.0" }), { status: 200 }),
      });
      expect(calls.some((call) => call.file === "npm" && call.args.includes("@openai/codex@latest"))).toBe(true);
      expect(recorded).toEqual([["codex", "npm"]]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it("throws when the agent is not installed", async () => {
    const { ctx } = createFakeCtx({ binaries: {} });
    await expect(uninstallAdapter(codexAdapter, { ...ctx, skipConfirm: true })).rejects.toThrow(/not installed/i);
  });

  it("uninstalls a native binary by running rm", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "agentdock-uninstall-"));
    const binDir = path.join(dir, "bin");
    await mkdir(binDir, { recursive: true });
    const binaryPath = path.join(binDir, "codex");
    await writeFile(binaryPath, "#!/bin/sh\necho 1.2.3\n", { mode: 0o755 });
    try {
      const { ctx, calls } = createFakeCtx({
        extraPaths: [binDir],
        env: { PATH: binDir },
        confirm: async () => true,
        execImpl: async (file, args = []) => {
          calls.push({ file, args });
          if (file === binaryPath) {
            return { stdout: "1.2.3", stderr: "", exitCode: 0 };
          }
          return { stdout: "", stderr: "", exitCode: 0 };
        },
      });
      const recorded: Array<[string, string | undefined]> = [];
      await uninstallAdapter(codexAdapter, {
        ...ctx,
        skipConfirm: true,
        recordVia: (id, via) => {
          recorded.push([id, via]);
        },
      });
      expect(calls.some((call) => call.file === "rm" && call.args.includes(binaryPath))).toBe(true);
      expect(recorded).toEqual([["codex", undefined]]);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});
