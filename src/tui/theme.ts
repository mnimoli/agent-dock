import type { DetectResult } from "../core/types.js";

export const theme = {
  accent: "cyan",
  muted: "gray",
  logoMuted: "gray",
  logoBright: "white",
  ready: "green",
  missing: "gray",
  outdated: "yellow",
  error: "red",
  tip: "#FF8C42",
  cardBg: "#1c1c1c",
  notice: "yellow",
  working: "cyan",
} as const;

export function statusColor(status: DetectResult["status"]): string {
  switch (status) {
    case "ready":
      return theme.ready;
    case "outdated":
      return theme.outdated;
    case "error":
      return theme.error;
    default:
      return theme.missing;
  }
}
