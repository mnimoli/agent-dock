import type { DetectResult, Lang } from "../core/types.js";
import { en } from "./en.js";
import { zh } from "./zh.js";

export type Messages = typeof en;

export function resolveLang(override?: string, locale = ""): Lang {
  const raw = (override ?? "").trim() || locale;
  return raw.toLowerCase().replaceAll("_", "-").startsWith("zh") ? "zh" : "en";
}

export function getMessages(lang: Lang): Messages {
  return lang === "zh" ? zh : en;
}

export function format(template: string, vars: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => vars[key] ?? "");
}

export function statusLabel(status: DetectResult["status"], t: Messages): string {
  switch (status) {
    case "ready":
      return t.statusReady;
    case "missing":
      return t.statusMissing;
    case "outdated":
      return t.statusOutdated;
    default:
      return t.statusError;
  }
}
