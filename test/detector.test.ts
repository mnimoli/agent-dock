import { chmod, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { builtinAdapters } from "../src/adapters/index.js";
import {
  compareVersions,
  detectAdapter,
  inferChannel,
  parseVersion,
  resolveBinary,
} from "../src/core/detector.js";
import { createFakeCtx } from "./helpers.js";

describe("parseVersion", () => {
  it("extracts the first semver-like token", () => {
    expect(parseVersion("codex-cli 0.153.2")).toBe("0.153.2");
    expect(parseVersion("2.1.198 (Claude Code)")).toBe("2.1.198");
    expect(parseVersion("no version here")).toBeUndefined();
  });
});

describe("inferChannel", () => {
  it("classifies npm, brew, scoop, and native paths", () => {
    expect(inferChannel("/home/me/.nvm/versions/node/v22.0.0/bin/codex")).toBe("npm");
    expect(inferChannel("/opt/homebrew/bin/claude")).toBe("brew");
    expect(inferChannel("C:\\Users\\me\\scoop\\shims\\opencode.exe")).toBe("scoop");
    expect(inferChannel("/home/me/.local/bin/claude")).toBe("native");
    expect(inferChannel("/home/me/.opencode/bin/opencode")).toBe("native");
  });
});

describe("compareVersions", () => {
  it("orders dotted versions", () => {
    expect(compareVersions("1.2.3", "1.2.4")).toBe(-1);
    expect(compareVersions("2.0.0", "1.9.9")).toBe(1);
    expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
  });
});

describe("detectAdapter", () => {
  it("returns missing when the binary is absent", async () => {
    const home = await mkdtemp(path.join(tmpdir(), "agentdock-missing-"));
    const { ctx } = createFakeCtx({
      homeDir: home,
      extraPaths: [path.join(home, "bin")],
      env: { PATH: path.join(home, "empty") },
    });
    const result = await detectAdapter(builtinAdapters[0]!, ctx);
    expect(result.status).toBe("missing");
    expect(result.binaryPath).toBeUndefined();
  });

  it("finds a binary on PATH and extra dirs, then reads --version", async () => {
    const home = await mkdtemp(path.join(tmpdir(), "agentdock-ready-"));
    const binDir = path.join(home, "bin");
    const { mkdir } = await import("node:fs/promises");
    await mkdir(binDir, { recursive: true });
    const binary = path.join(binDir, "codex");
    await writeFile(binary, "#!/bin/sh\necho codex 9.8.7\n");
    await chmod(binary, 0o755);

    const { ctx, calls } = createFakeCtx({
      homeDir: home,
      extraPaths: [binDir],
      env: { PATH: binDir, HOME: home },
      execImpl: async (file, args = []) => {
        expect(file).toBe(binary);
        expect(args).toEqual(["--version"]);
        return { stdout: "codex 9.8.7", stderr: "", exitCode: 0 };
      },
    });

    const result = await detectAdapter(builtinAdapters[0]!, ctx);
    expect(resolveBinary(builtinAdapters[0]!, ctx)).toBe(binary);
    expect(result.status).toBe("ready");
    expect(result.version).toBe("9.8.7");
    expect(result.channel).toBe("native");
    expect(calls).toEqual([]);
  });

  it("marks outdated when a newer npm version exists", async () => {
    const home = await mkdtemp(path.join(tmpdir(), "agentdock-old-"));
    const binDir = path.join(home, "bin");
    const { mkdir } = await import("node:fs/promises");
    await mkdir(binDir, { recursive: true });
    const binary = path.join(binDir, "codex");
    await writeFile(binary, "#!/bin/sh\necho 1.0.0\n");
    await chmod(binary, 0o755);

    const { ctx } = createFakeCtx({
      homeDir: home,
      extraPaths: [binDir],
      env: { PATH: binDir },
      execImpl: async () => ({ stdout: "1.0.0", stderr: "", exitCode: 0 }),
    });

    const result = await detectAdapter(builtinAdapters[0]!, ctx, {
      checkLatest: true,
      fetchImpl: async () =>
        new Response(JSON.stringify({ version: "1.2.0" }), { status: 200 }),
    });
    expect(result.status).toBe("outdated");
    expect(result.latestVersion).toBe("1.2.0");
  });
});
