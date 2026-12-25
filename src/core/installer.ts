import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { format, getMessages, resolveLang, type Messages } from "../i18n/index.js";
import type { AgentAdapter, DetectResult, InstallCtx, InstallVia, PlatformCtx, ShellCommand } from "./types.js";
import { detectAdapter } from "./detector.js";

export class UserCancelledError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UserCancelledError";
  }
}

export type RemoteScriptIssue = "html" | "empty";

export function inspectRemoteScript(body: string): RemoteScriptIssue | null {
  const trimmed = body.trim();
  if (!trimmed) {
    return "empty";
  }
  const head = trimmed.slice(0, 2048).toLowerCase();
  if (
    head.startsWith("<!") ||
    head.startsWith("<html") ||
    head.includes("<!doctype html") ||
    head.includes("<html ") ||
    head.includes("unavailable in region")
  ) {
    return "html";
  }
  return null;
}

export function npmInstallCommand(npmPackage: string, latest = false): ShellCommand {
  const pkg = latest ? `${npmPackage}@latest` : npmPackage;
  return {
    file: "npm",
    args: ["install", "-g", pkg],
    display: `npm install -g ${pkg}`,
  };
}

export function npmUninstallCommand(npmPackage: string): ShellCommand {
  return {
    file: "npm",
    args: ["uninstall", "-g", npmPackage],
    display: `npm uninstall -g ${npmPackage}`,
  };
}

export function isProtectedBinPath(binaryPath: string): boolean {
  const normalized = binaryPath.replace(/\\/g, "/").toLowerCase();
  if (
    normalized.startsWith("/usr/bin/") ||
    normalized.startsWith("/usr/sbin/") ||
    normalized.startsWith("/bin/") ||
    normalized.startsWith("/sbin/") ||
    normalized.startsWith("/usr/lib/") ||
    normalized.startsWith("/usr/libexec/")
  ) {
    return true;
  }
  return (
    /^[a-z]:\/windows\//.test(normalized) ||
    normalized.includes("/program files/") ||
    normalized.includes("/program files (x86)/") ||
    normalized.includes("/system32/")
  );
}

export function fileRemoveCommand(ctx: PlatformCtx, binaryPath: string): ShellCommand {
  if (ctx.isWindows && !ctx.isWsl) {
    return {
      file: "cmd",
      args: ["/c", "del", "/f", "/q", binaryPath],
      display: `del /f /q ${binaryPath}`,
    };
  }
  return {
    file: "rm",
    args: ["-f", binaryPath],
    display: `rm -f ${binaryPath}`,
  };
}

export type UninstallVia = "npm" | "brew" | "scoop" | "file";

export function previewUninstall(
  adapter: AgentAdapter,
  ctx: PlatformCtx,
  detected?: Pick<DetectResult, "status" | "channel" | "binaryPath" | "installVia">,
  via?: InstallVia,
): { via: UninstallVia; command: ShellCommand } | null {
  if (!detected || detected.status === "missing" || !detected.binaryPath) {
    return null;
  }
  const resolved = via ?? resolveInstallVia(detected);
  if (resolved === "npm" && adapter.npmPackage && ctx.which("npm")) {
    return { via: "npm", command: npmUninstallCommand(adapter.npmPackage) };
  }
  if (!resolved && detected.channel === "npm" && adapter.npmPackage && ctx.which("npm")) {
    return { via: "npm", command: npmUninstallCommand(adapter.npmPackage) };
  }
  if (!resolved && detected.channel === "brew" && ctx.which("brew")) {
    const formula = adapter.binaries[0] ?? adapter.id;
    return {
      via: "brew",
      command: { file: "brew", args: ["uninstall", formula], display: `brew uninstall ${formula}` },
    };
  }
  if (!resolved && detected.channel === "scoop" && ctx.which("scoop")) {
    const name = adapter.binaries[0] ?? adapter.id;
    return {
      via: "scoop",
      command: { file: "scoop", args: ["uninstall", name], display: `scoop uninstall ${name}` },
    };
  }
  if (resolved === "npm") {
    return null;
  }
  if (isProtectedBinPath(detected.binaryPath)) {
    return null;
  }
  return { via: "file", command: fileRemoveCommand(ctx, detected.binaryPath) };
}

function prefersNpm(adapter: AgentAdapter, ctx: InstallCtx | PlatformCtx): boolean {
  return Boolean(("preferNpm" in ctx && ctx.preferNpm) || adapter.preferNpm);
}

export interface InstallMethod {
  via: InstallVia;
  command: ShellCommand;
}

export function listInstallMethods(adapter: AgentAdapter, ctx: PlatformCtx): InstallMethod[] {
  const methods: InstallMethod[] = [];
  const npm =
    adapter.npmPackage && ctx.which("npm")
      ? { via: "npm" as const, command: npmInstallCommand(adapter.npmPackage) }
      : null;
  const official = adapter.officialCommand(ctx, "install");
  const officialMethod = official ? { via: "official" as const, command: official } : null;
  if (prefersNpm(adapter, ctx)) {
    if (npm) {
      methods.push(npm);
    }
    if (officialMethod) {
      methods.push(officialMethod);
    }
  } else {
    if (officialMethod) {
      methods.push(officialMethod);
    }
    if (npm) {
      methods.push(npm);
    }
  }
  return methods;
}

export function previewInstall(
  adapter: AgentAdapter,
  ctx: PlatformCtx,
  preferNpm = false,
): InstallMethod | null {
  const methods = listInstallMethods(adapter, { ...ctx, preferNpm: preferNpm || undefined } as InstallCtx);
  if (preferNpm) {
    return methods.find((method) => method.via === "npm") ?? methods[0] ?? null;
  }
  return methods[0] ?? null;
}

export function previewUpdate(
  adapter: AgentAdapter,
  ctx: PlatformCtx,
  channel?: string,
  via?: InstallVia,
): InstallMethod | null {
  const resolved = via ?? (channel === "npm" || (!channel && adapter.preferNpm) ? "npm" : "official");
  if (resolved === "npm") {
    if (adapter.npmPackage && ctx.which("npm")) {
      return { via: "npm", command: npmInstallCommand(adapter.npmPackage, true) };
    }
    return null;
  }
  const official = adapter.officialCommand(ctx, "update");
  return official ? { via: "official", command: official } : null;
}

export function resolveInstallVia(
  detected?: Pick<DetectResult, "channel" | "installVia">,
  rememberedVia?: InstallVia,
): InstallVia | undefined {
  if (rememberedVia) {
    return rememberedVia;
  }
  if (detected?.installVia) {
    return detected.installVia;
  }
  if (detected?.channel === "npm") {
    return "npm";
  }
  if (detected?.channel === "native" || detected?.channel === "unknown") {
    return "official";
  }
  return undefined;
}

function issueMessage(t: Messages, issue: RemoteScriptIssue): string {
  return issue === "html" ? t.officialBlocked : t.officialEmpty;
}

async function downloadRemoteScript(ctx: InstallCtx, url: string): Promise<string> {
  const curl = ctx.isWindows && !ctx.isWsl ? "curl.exe" : "curl";
  const result = await ctx.exec(curl, ["-fsSL", url], { inherit: false, reject: false });
  if (result.exitCode !== 0) {
    throw new Error((result.stderr || result.stdout || `Failed to download ${url}`).trim());
  }
  return result.stdout;
}

async function runValidatedScript(ctx: InstallCtx, command: ShellCommand, body: string): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), "agentdock-install-"));
  const isPowerShell = command.scriptShell === "powershell";
  const scriptPath = path.join(dir, isPowerShell ? "install.ps1" : "install.sh");
  await writeFile(scriptPath, body, { mode: 0o700 });
  try {
    const result = isPowerShell
      ? await ctx.exec("powershell", ["-ExecutionPolicy", "Bypass", "-File", scriptPath], {
          inherit: shouldInherit(ctx),
          reject: false,
        })
      : await ctx.exec(command.scriptShell ?? "sh", [scriptPath], {
          inherit: shouldInherit(ctx),
          reject: false,
        });
    if (result.exitCode !== 0) {
      throw new Error(`Command failed: ${command.display}`);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function runCommand(ctx: InstallCtx, command: ShellCommand, t: Messages): Promise<void> {
  if (command.remoteScriptUrl) {
    const body = await downloadRemoteScript(ctx, command.remoteScriptUrl);
    const issue = inspectRemoteScript(body);
    if (issue) {
      throw new Error(issueMessage(t, issue));
    }
    await runValidatedScript(ctx, command, body);
    return;
  }

  const result = await ctx.exec(command.file, command.args, {
    shell: command.shell,
    inherit: shouldInherit(ctx),
    reject: false,
  });
  if (result.exitCode !== 0) {
    throw new Error(result.stderr || result.stdout || `Command failed: ${command.display}`);
  }
  if (!shouldInherit(ctx) && result.stdout.trim()) {
    ctx.log(result.stdout.trim());
  }
}

function shouldInherit(ctx: InstallCtx): boolean {
  return ctx.inheritOutput !== false;
}

async function confirmAndRun(
  ctx: InstallCtx,
  message: string,
  command: ShellCommand,
  t: Messages,
): Promise<void> {
  ctx.log(command.display);
  if (!ctx.skipConfirm) {
    const ok = await ctx.confirm(message, command.display);
    if (!ok) {
      throw new UserCancelledError("cancelled");
    }
  }
  await runCommand(ctx, command, t);
}

function messagesFor(ctx: InstallCtx): Messages {
  if (ctx.lang) {
    return getMessages(ctx.lang);
  }
  return getMessages(
    resolveLang(
      ctx.env.AGENTDOCK_LANG,
      ctx.env.LC_ALL ?? ctx.env.LC_MESSAGES ?? ctx.env.LANG ?? "",
    ),
  );
}

async function runInstallMethod(
  adapter: AgentAdapter,
  ctx: InstallCtx,
  method: InstallMethod,
  t: Messages,
): Promise<void> {
  const message = method.via === "npm" ? t.confirmNpm : t.confirmInstall;
  await confirmAndRun(ctx, message, method.command, t);
  ctx.recordVia?.(adapter.id, method.via);
}

export async function installAdapter(adapter: AgentAdapter, ctx: InstallCtx): Promise<void> {
  const t = messagesFor(ctx);
  const current = await detectAdapter(adapter, ctx);
  if (current.status !== "missing") {
    ctx.log(t.alreadyInstalled);
  }

  const methods = listInstallMethods(adapter, ctx);
  if (ctx.via) {
    const method = methods.find((item) => item.via === ctx.via);
    if (!method) {
      const available = methods.map((item) => item.via).join(", ") || t.unknown;
      throw new Error(format(t.unknownVia, { via: ctx.via, methods: available }));
    }
    await runInstallMethod(adapter, ctx, method, t);
    return;
  }

  if (methods.length === 0) {
    if (adapter.npmPackage && !ctx.which("npm")) {
      throw new Error(t.missingNpm);
    }
    throw new Error(t.noInstallMethod);
  }

  let lastError: unknown;
  for (const [index, method] of methods.entries()) {
    try {
      await runInstallMethod(adapter, ctx, method, t);
      return;
    } catch (err) {
      if (err instanceof UserCancelledError) {
        throw err;
      }
      lastError = err;
      ctx.log(err instanceof Error ? err.message : String(err));
      if (index < methods.length - 1) {
        ctx.log(method.via === "npm" ? t.npmFailedFallback : t.officialFailedFallback);
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error(t.noInstallMethod);
}

export async function updateAdapter(adapter: AgentAdapter, ctx: InstallCtx): Promise<void> {
  const t = messagesFor(ctx);
  const current = await detectAdapter(adapter, ctx, {
    checkLatest: ctx.checkLatest ?? true,
    fetchImpl: ctx.fetchImpl,
  });
  if (current.status === "missing") {
    throw new Error(t.notInstalled);
  }
  if (current.version && current.latestVersion && current.version === current.latestVersion) {
    ctx.log(format(t.updateLatest, { id: adapter.id, version: current.version }));
    return;
  }

  const via = ctx.rememberedVia ?? current.installVia;
  const preview = previewUpdate(adapter, ctx, current.channel, via);
  if (!preview) {
    throw new Error(t.noInstallMethod);
  }
  try {
    const message = preview.via === "npm" ? t.confirmNpm : t.confirmUpdate;
    await confirmAndRun(ctx, message, preview.command, t);
    ctx.recordVia?.(adapter.id, preview.via);
  } catch (err) {
    if (err instanceof UserCancelledError) {
      throw err;
    }
    if (!via && preview.via === "official" && adapter.npmPackage) {
      ctx.log(err instanceof Error ? err.message : String(err));
      ctx.log(t.officialFailedFallback);
      await runInstallMethod(adapter, ctx, { via: "npm", command: npmInstallCommand(adapter.npmPackage, true) }, t);
      return;
    }
    throw err;
  }
}

export async function uninstallAdapter(adapter: AgentAdapter, ctx: InstallCtx): Promise<void> {
  const t = messagesFor(ctx);
  const current = await detectAdapter(adapter, ctx);
  if (current.status === "missing" || !current.binaryPath) {
    throw new Error(t.notInstalled);
  }
  const via = ctx.rememberedVia ?? current.installVia;
  const preview = previewUninstall(adapter, ctx, current, via);
  if (!preview) {
    if (isProtectedBinPath(current.binaryPath)) {
      throw new Error(format(t.cannotUninstallSystem, { path: current.binaryPath }));
    }
    throw new Error(t.noUninstallMethod);
  }
  await confirmAndRun(ctx, t.confirmUninstall, preview.command, t);
  ctx.recordVia?.(adapter.id, undefined);
}
