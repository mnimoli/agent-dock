import fs from "node:fs";
import path from "node:path";

function pathExts(isWindows: boolean, env: NodeJS.ProcessEnv): string[] {
  if (!isWindows) {
    return [""];
  }
  const raw = env.PATHEXT ?? ".EXE;.CMD;.BAT;.COM";
  return ["", ...raw.split(";").filter(Boolean)];
}

export function isExecutable(filePath: string): boolean {
  try {
    const stat = fs.statSync(filePath);
    if (!stat.isFile()) {
      return false;
    }
    if (process.platform === "win32") {
      return true;
    }
    return (stat.mode & 0o111) !== 0;
  } catch {
    return false;
  }
}

export function splitPathEnv(env: NodeJS.ProcessEnv, isWindows: boolean): string[] {
  const raw = env.PATH ?? env.Path ?? "";
  const sep = isWindows ? ";" : ":";
  return raw.split(sep).map((entry) => entry.trim()).filter(Boolean);
}

export function lookOnPath(
  name: string,
  searchPaths: string[],
  isWindows: boolean,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  const seen = new Set<string>();
  const exts = pathExts(isWindows, env);
  const hasExt = path.extname(name).length > 0;

  for (const dir of searchPaths) {
    if (!dir) {
      continue;
    }
    for (const ext of exts) {
      const fileName = !hasExt && ext ? `${name}${ext}` : name;
      const candidate = path.resolve(dir, fileName);
      const key = candidate.toLowerCase();
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      if (isExecutable(candidate)) {
        return candidate;
      }
    }
  }
  return undefined;
}

export function createWhich(
  isWindows: boolean,
  env: NodeJS.ProcessEnv,
  defaultExtra: string[] = [],
): (name: string, extraPaths?: string[]) => string | undefined {
  return (name: string, extraPaths: string[] = []) => {
    const search = [...extraPaths, ...defaultExtra, ...splitPathEnv(env, isWindows)];
    return lookOnPath(name, search, isWindows, env);
  };
}
