import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { PlatformCtx } from "../core/types.js";

export function isWsl(platform: NodeJS.Platform = process.platform): boolean {
  if (platform !== "linux") {
    return false;
  }
  try {
    return /microsoft|wsl/i.test(fs.readFileSync("/proc/version", "utf8"));
  } catch {
    return false;
  }
}

export function uniquePaths(dirs: Array<string | undefined | null>): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const dir of dirs) {
    if (!dir) {
      continue;
    }
    const resolved = path.resolve(dir);
    const key = process.platform === "win32" ? resolved.toLowerCase() : resolved;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    out.push(resolved);
  }
  return out;
}

export function defaultSearchDirs(homeDir: string, env: NodeJS.ProcessEnv, isWindows: boolean): string[] {
  const dirs: Array<string | undefined> = [
    env.OPENCODE_INSTALL_DIR,
    env.XDG_BIN_DIR,
    path.join(homeDir, ".local", "bin"),
    path.join(homeDir, "bin"),
    path.join(homeDir, ".opencode", "bin"),
    path.join(homeDir, ".npm-global", "bin"),
    "/opt/homebrew/bin",
    "/usr/local/bin",
    "/home/linuxbrew/.linuxbrew/bin",
  ];

  if (isWindows) {
    const localApp = env.LOCALAPPDATA ?? path.join(homeDir, "AppData", "Local");
    const roaming = env.APPDATA ?? path.join(homeDir, "AppData", "Roaming");
    dirs.push(
      path.join(roaming, "npm"),
      path.join(localApp, "Programs"),
      path.join(homeDir, "scoop", "shims"),
    );
  } else {
    dirs.push(path.join(homeDir, ".nvm", "current", "bin"));
  }

  return uniquePaths(dirs);
}

export function configFilePath(homeDir = os.homedir(), env: NodeJS.ProcessEnv = process.env): string {
  if (process.platform === "win32") {
    const roaming = env.APPDATA ?? path.join(homeDir, "AppData", "Roaming");
    return path.join(roaming, "agentdock", "config.toml");
  }
  const xdg = env.XDG_CONFIG_HOME ?? path.join(homeDir, ".config");
  return path.join(xdg, "agentdock", "config.toml");
}

export function dirExists(dir: string): boolean {
  try {
    return fs.statSync(dir).isDirectory();
  } catch {
    return false;
  }
}

export function isWritableDir(dir: string): boolean {
  try {
    fs.accessSync(dir, fs.constants.W_OK);
    return true;
  } catch {
    return false;
  }
}

export function collectSearchPaths(ctx: Pick<PlatformCtx, "homeDir" | "env" | "isWindows" | "extraPaths">): string[] {
  return uniquePaths([
    ...ctx.extraPaths,
    ...defaultSearchDirs(ctx.homeDir, ctx.env, ctx.isWindows),
  ]);
}
