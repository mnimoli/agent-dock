import { chmod, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { defineAdapter } from "../src/adapters/define.js";
import { AdapterRegistry } from "../src/core/registry.js";
import {
  detectAllAgents,
  formatDetectTable,
  runDoctor,
  runInstall,
  runLaunch,
  runList,
  runUninstall,
  runUpdate,
  runWithLogs,
} from "../src/core/commands.js";
import { UserCancelledError } from "../src/core/installer.js";
import { createFakeAppContext } from "./helpers.js";

function testAdapter(id = "codex") {
  return defineAdapter({
    id,
    name: id === "codex" ? "Codex" : id,
    binaries: [id],
    npmPackage: `@scope/${id}`,
    preferNpm: true,
    officialCommand: () => null,
  });
}

describe("detectAllAgents", () => {
  it("applies remembered via only to installed agents", async () => {
    const home = await mkdtemp(path.join(tmpdir(), "agentdock-detect-all-"));
    const binDir = path.join(home, "bin");
    await mkdir(binDir, { recursive: true });
    const binary = path.join(binDir, "codex");
    await writeFile(binary, "#!/bin/sh\necho 1.2.3\n");
    await chmod(binary, 0o755);
    const { ctx } = createFakeAppContext({
      homeDir: home,
      extraPaths: [binDir],
      env: { PATH: binDir },
      config: { agents: { codex: { via: "official" }, claude: { via: "npm" } } },
      execImpl: async (file) => {
        if (String(file).endsWith("codex")) {
          return { stdout: "1.2.3", stderr: "", exitCode: 0 };
        }
        return { stdout: "", stderr: "", exitCode: 1 };
      },
    });
    const registry = new AdapterRegistry([testAdapter("codex"), testAdapter("claude")]);
    const rows = await detectAllAgents(ctx, registry);
    expect(rows.find((row) => row.id === "codex")?.installVia).toBe("official");
    expect(rows.find((row) => row.id === "claude")?.status).toBe("missing");
    expect(rows.find((row) => row.id === "claude")?.installVia).toBeUndefined();
  });
});

describe("formatDetectTable", () => {
  it("renders localized headers and remembered channel", () => {
    const { ctx } = createFakeAppContext({ env: { AGENTDOCK_LANG: "zh" } });
    const table = formatDetectTable(ctx, [
      {
        id: "codex",
        name: "Codex",
        status: "ready",
        version: "1.2.3",
        channel: "npm",
        installVia: "official",
        binaryPath: "/home/me/.local/bin/codex",
      },
    ]);
    expect(table).toContain("智能体");
    expect(table).toContain("就绪");
    expect(table).toContain("official");
    expect(table).toContain("/home/me/.local/bin/codex");
  });
});

describe("command runners", () => {
  it("lists agents through the shared detect path", async () => {
    const logs: string[] = [];
    const { ctx } = createFakeAppContext({
      env: { PATH: "/nonexistent", LANG: "en_US.UTF-8" },
      extraPaths: [],
      logs,
    });
    const code = await runList(ctx, new AdapterRegistry([testAdapter()]));
    expect(code).toBe(0);
    expect(logs.join("\n")).toContain("Codex");
    expect(logs.join("\n")).toContain("missing");
  });

  it("installs with an explicit via and records success", async () => {
    const logs: string[] = [];
    const recorded: Array<[string, string | undefined]> = [];
    const { ctx, calls } = createFakeAppContext({
      binaries: { npm: "/usr/bin/npm" },
      logs,
      recordVia: (id, via) => {
        recorded.push([id, via]);
      },
      execImpl: async (file, args = []) => {
        calls.push({ file, args });
        return { stdout: "", stderr: "", exitCode: 0 };
      },
    });
    const code = await runInstall(ctx, new AdapterRegistry([testAdapter()]), "codex", "npm");
    expect(code).toBe(0);
    expect(calls.some((call) => call.file === "npm")).toBe(true);
    expect(recorded).toEqual([["codex", "npm"]]);
    expect(logs.at(-1)).toBe(ctx.messages.installOk);
  });

  it("maps unknown agents and cancellations to exit 1", async () => {
    const logs: string[] = [];
    const { ctx } = createFakeAppContext({ logs });
    expect(await runInstall(ctx, new AdapterRegistry([testAdapter()]), "nope")).toBe(1);
    expect(logs.join("\n")).toMatch(/Unknown agent "nope"/);

    const cancelling = defineAdapter({
      id: "codex",
      name: "Codex",
      binaries: ["codex"],
      npmPackage: "@scope/codex",
      preferNpm: true,
      officialCommand: () => null,
    });
    const { ctx: cancelCtx, calls } = createFakeAppContext({
      binaries: { npm: "/usr/bin/npm" },
      confirm: async () => false,
      skipConfirm: false,
    });
    const cancelLogs: string[] = [];
    cancelCtx.log = (message) => {
      cancelLogs.push(message);
    };
    expect(await runInstall(cancelCtx, new AdapterRegistry([cancelling]), "codex", "npm")).toBe(1);
    expect(cancelLogs).toContain(cancelCtx.messages.cancelled);
    expect(calls).toEqual([]);
  });

  it("skips missing agents on bulk update and fails a named missing update", async () => {
    const logs: string[] = [];
    const { ctx } = createFakeAppContext({
      env: { PATH: "/nonexistent" },
      extraPaths: [],
      logs,
    });
    const registry = new AdapterRegistry([testAdapter("codex"), testAdapter("claude")]);
    expect(await runUpdate(ctx, registry)).toBe(0);
    expect(logs.some((line) => line.includes("Skipping codex"))).toBe(true);

    logs.length = 0;
    expect(await runUpdate(ctx, registry, "codex")).toBe(1);
    expect(logs.join("\n")).toMatch(/not installed/i);
  });

  it("uninstalls through the command wrapper", async () => {
    const home = await mkdtemp(path.join(tmpdir(), "agentdock-cmd-uninstall-"));
    const binDir = path.join(home, "bin");
    await mkdir(binDir, { recursive: true });
    const binaryPath = path.join(binDir, "codex");
    await writeFile(binaryPath, "#!/bin/sh\necho 1.2.3\n");
    await chmod(binaryPath, 0o755);
    const logs: string[] = [];
    const { ctx, calls } = createFakeAppContext({
      extraPaths: [binDir],
      env: { PATH: binDir },
      logs,
      execImpl: async (file, args = []) => {
        calls.push({ file, args });
        if (file === binaryPath) {
          return { stdout: "1.2.3", stderr: "", exitCode: 0 };
        }
        return { stdout: "", stderr: "", exitCode: 0 };
      },
    });
    expect(await runUninstall(ctx, new AdapterRegistry([testAdapter()]), "codex")).toBe(0);
    expect(calls.some((call) => call.file === "rm" && call.args.includes(binaryPath))).toBe(true);
    expect(logs.at(-1)).toBe(ctx.messages.uninstallOk);
  });

  it("launches an installed agent and surfaces missing binaries", async () => {
    const home = await mkdtemp(path.join(tmpdir(), "agentdock-cmd-launch-"));
    const binDir = path.join(home, "bin");
    await mkdir(binDir, { recursive: true });
    const binaryPath = path.join(binDir, "codex");
    await writeFile(binaryPath, "#!/bin/sh\n");
    await chmod(binaryPath, 0o755);
    const { ctx, calls } = createFakeAppContext({
      extraPaths: [binDir],
      env: { PATH: binDir },
      cwd: "/work/project",
      execImpl: async (file, args = []) => {
        calls.push({ file, args });
        return { stdout: "1.0.0", stderr: "", exitCode: file === binaryPath && args[0] === "--version" ? 0 : 7 };
      },
    });
    const registry = new AdapterRegistry([testAdapter()]);
    expect(await runLaunch(ctx, registry, "codex", ["--resume"])).toBe(7);
    expect(calls.some((call) => call.file === binaryPath && call.args.includes("--resume"))).toBe(true);

    const missing = createFakeAppContext({ env: { PATH: "/nonexistent" }, extraPaths: [] });
    expect(await runLaunch(missing.ctx, registry, "codex", [])).toBe(1);
  });

  it("returns doctor status from runtime checks", async () => {
    const logs: string[] = [];
    const { ctx } = createFakeAppContext({
      binaries: { npm: "/usr/bin/npm", curl: "/usr/bin/curl" },
      env: { PATH: "/nonexistent" },
      extraPaths: [],
      logs,
    });
    const code = await runDoctor(ctx, new AdapterRegistry([testAdapter()]));
    expect(code).toBe(0);
    expect(logs.join("\n")).toContain("AgentDock doctor");
    expect(logs.join("\n")).toContain("npm");
  });

  it("captures logs without inheriting subprocess output", async () => {
    const { ctx } = createFakeAppContext({
      binaries: { npm: "/usr/bin/npm" },
      execImpl: async () => ({ stdout: "", stderr: "", exitCode: 0 }),
    });
    const { code, logs } = await runWithLogs(ctx, async (next) => {
      expect(next.skipConfirm).toBe(true);
      expect(next.inheritOutput).toBe(false);
      next.log("hello");
      return 0;
    });
    expect(code).toBe(0);
    expect(logs).toEqual(["hello"]);
  });

  it("treats UserCancelledError as a cancelled command", async () => {
    const adapter = defineAdapter({
      id: "codex",
      name: "Codex",
      binaries: ["codex"],
      officialCommand: () => null,
      npmPackage: "@scope/codex",
    });
    adapter.install = async () => {
      throw new UserCancelledError("cancelled");
    };
    const logs: string[] = [];
    const { ctx } = createFakeAppContext({ logs, binaries: { npm: "/usr/bin/npm" } });
    expect(await runInstall(ctx, new AdapterRegistry([adapter]), "codex", "npm")).toBe(1);
    expect(logs).toContain(ctx.messages.cancelled);
  });
});
