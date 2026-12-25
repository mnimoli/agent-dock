import path from "node:path";
import { collectSearchPaths, uniquePaths } from "../platform/paths.js";
import { lookOnPath, splitPathEnv } from "../platform/which.js";
import type { AgentAdapter, DetectResult, InstallChannel, PlatformCtx } from "./types.js";

export function parseVersion(output: string): string | undefined {
  const match = output.match(/\d+\.\d+\.\d+(?:[-+][\w.]+)?/);
  return match?.[0];
}

export function inferChannel(binaryPath: string): InstallChannel {
  const normalized = binaryPath.replace(/\\/g, "/").toLowerCase();
  if (
    normalized.includes("/node_modules/") ||
    normalized.includes("/npm/") ||
    /(^|\/)npm$/.test(path.posix.dirname(normalized)) ||
    /(?:^|\/)\.?nvm\//.test(normalized) ||
    /(?:^|\/)\.?fnm\//.test(normalized) ||
    /(?:^|\/)\.?volta\//.test(normalized)
  ) {
    return "npm";
  }
  if (
    normalized.includes("/homebrew/") ||
    normalized.includes("/linuxbrew/") ||
    normalized.includes("/cellar/") ||
    normalized.includes("/opt/homebrew/")
  ) {
    return "brew";
  }
  if (normalized.includes("scoop")) {
    return "scoop";
  }
  if (
    normalized.includes("/.local/bin/") ||
    normalized.includes("/.opencode/bin/") ||
    normalized.endsWith("/.local/bin") ||
    /\/bin\/[^/]+$/.test(normalized)
  ) {
    return "native";
  }
  return "unknown";
}

export function compareVersions(a: string, b: string): number {
  const pa = a.split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0);
  const pb = b.split(/[.+-]/).map((part) => Number.parseInt(part, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i += 1) {
    const da = pa[i] ?? 0;
    const db = pb[i] ?? 0;
    if (da !== db) {
      return da < db ? -1 : 1;
    }
  }
  return 0;
}

export async function fetchNpmLatest(
  npmPackage: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string | undefined> {
  const url = `https://registry.npmjs.org/${npmPackage.replace("/", "%2F")}/latest`;
  try {
    const res = await fetchImpl(url);
    if (!res.ok) {
      return undefined;
    }
    const json = (await res.json()) as { version?: string };
    return json.version;
  } catch {
    return undefined;
  }
}

export function resolveBinary(adapter: AgentAdapter, ctx: PlatformCtx): string | undefined {
  const search = uniquePaths([
    ...splitPathEnv(ctx.env, ctx.isWindows),
    ...collectSearchPaths(ctx),
    ...(adapter.extraSearchDirs?.(ctx) ?? []),
  ]);
  for (const name of adapter.binaries) {
    const found = lookOnPath(name, search, ctx.isWindows, ctx.env);
    if (found) {
      return found;
    }
  }
  return undefined;
}

export async function detectAdapter(
  adapter: AgentAdapter,
  ctx: PlatformCtx,
  options: { checkLatest?: boolean; fetchImpl?: typeof fetch } = {},
): Promise<DetectResult> {
  const binaryPath = resolveBinary(adapter, ctx);
  if (!binaryPath) {
    return {
      id: adapter.id,
      name: adapter.name,
      status: "missing",
      channel: "unknown",
    };
  }

  let version: string | undefined;
  let error: string | undefined;
  try {
    const result = await ctx.exec(binaryPath, ["--version"], { reject: false });
    version = parseVersion(`${result.stdout}\n${result.stderr}`);
    if (result.exitCode !== 0 && !version) {
      error = (result.stderr || result.stdout || `exit ${result.exitCode}`).trim();
    }
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  let latestVersion: string | undefined;
  if (options.checkLatest && adapter.npmPackage) {
    latestVersion = await fetchNpmLatest(adapter.npmPackage, options.fetchImpl);
  }

  let status: DetectResult["status"] = error && !version ? "error" : "ready";
  if (status === "ready" && version && latestVersion && compareVersions(version, latestVersion) < 0) {
    status = "outdated";
  }

  return {
    id: adapter.id,
    name: adapter.name,
    status,
    version,
    latestVersion,
    binaryPath,
    channel: inferChannel(binaryPath),
    error,
  };
}
