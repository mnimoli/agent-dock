import type { InstallVia } from "./types.js";

export function parseInstallVia(raw: string | undefined): InstallVia | undefined {
  if (!raw) {
    return undefined;
  }
  const via = raw.toLowerCase();
  if (via === "npm" || via === "official") {
    return via;
  }
  throw new Error(`Unknown install method "${raw}". Available: npm, official`);
}

export function splitLaunchArgs(raw: string[]): string[] {
  const marker = raw.indexOf("--");
  if (marker >= 0) {
    return raw.slice(marker + 1);
  }
  return raw;
}
