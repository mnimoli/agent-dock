import { detectAdapter } from "../core/detector.js";
import { installAdapter, uninstallAdapter, updateAdapter } from "../core/installer.js";
import { launchAdapter } from "../core/launcher.js";
import type { AgentAdapter, InstallAction, PlatformCtx, ShellCommand } from "../core/types.js";

export interface AdapterSpec {
  id: string;
  name: string;
  binaries: string[];
  npmPackage?: string;
  extraSearchDirs?: (ctx: PlatformCtx) => string[];
  preferNpm?: boolean;
  officialCommand: (ctx: PlatformCtx, action: InstallAction) => ShellCommand | null;
}

export function defineAdapter(spec: AdapterSpec): AgentAdapter {
  const adapter: AgentAdapter = {
    ...spec,
    detect: (ctx) => detectAdapter(adapter, ctx),
    install: (ctx) => installAdapter(adapter, ctx),
    update: (ctx) => updateAdapter(adapter, ctx),
    uninstall: (ctx) => uninstallAdapter(adapter, ctx),
    launch: (ctx) => launchAdapter(adapter, ctx),
  };
  return adapter;
}

export function unixScript(url: string, shell = "sh"): ShellCommand {
  const display = `curl -fsSL ${url} | ${shell}`;
  return {
    file: "sh",
    args: ["-lc", display],
    display,
    remoteScriptUrl: url,
    scriptShell: shell,
  };
}

export function powershellScript(url: string): ShellCommand {
  const display = `irm ${url} | iex`;
  return {
    file: "powershell",
    args: ["-ExecutionPolicy", "Bypass", "-Command", display],
    display: `powershell -ExecutionPolicy Bypass -Command "${display}"`,
    remoteScriptUrl: url,
    scriptShell: "powershell",
  };
}

export function officialOrNull(
  ctx: PlatformCtx,
  unixUrl: string,
  unixShell: string,
  windowsUrl: string,
): ShellCommand | null {
  if (ctx.isWindows && !ctx.isWsl) {
    return powershellScript(windowsUrl);
  }
  if (!ctx.which("curl", ctx.extraPaths)) {
    return null;
  }
  return unixScript(unixUrl, unixShell);
}
