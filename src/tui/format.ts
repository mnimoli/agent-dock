import type { DoctorReport } from "../core/doctor.js";
import type { DetectResult } from "../core/types.js";
import { format, statusLabel, type Messages } from "../i18n/index.js";

export { statusLabel };

export function displayWidth(value: string): number {
  let width = 0;
  for (const char of value) {
    width += isWide(char.codePointAt(0) ?? 0) ? 2 : 1;
  }
  return width;
}

function isWide(code: number): boolean {
  return (
    code >= 0x1100 &&
    (code <= 0x115f ||
      code === 0x2329 ||
      code === 0x232a ||
      (code >= 0x2e80 && code <= 0xa4cf && code !== 0x303f) ||
      (code >= 0xac00 && code <= 0xd7a3) ||
      (code >= 0xf900 && code <= 0xfaff) ||
      (code >= 0xfe10 && code <= 0xfe19) ||
      (code >= 0xfe30 && code <= 0xfe6f) ||
      (code >= 0xff00 && code <= 0xff60) ||
      (code >= 0xffe0 && code <= 0xffe6) ||
      (code >= 0x20000 && code <= 0x2fe1f))
  );
}

export function padDisplay(value: string, width: number): string {
  if (width <= 0) {
    return "";
  }
  const truncated = displayWidth(value) > width ? truncateMiddle(value, width) : value;
  return truncated + " ".repeat(Math.max(0, width - displayWidth(truncated)));
}

function trimSlash(value: string): string {
  return value.replace(/[/\\]+$/, "");
}

export function homeize(filePath: string, homeDir: string): string {
  if (!filePath || !homeDir) {
    return filePath;
  }
  const home = trimSlash(homeDir.replaceAll("\\", "/"));
  const file = trimSlash(filePath.replaceAll("\\", "/"));
  if (file === home || file.toLowerCase() === home.toLowerCase()) {
    return "~";
  }
  if (file.startsWith(`${home}/`)) {
    return `~${file.slice(home.length)}`;
  }
  const homeLower = home.toLowerCase();
  if (file.toLowerCase().startsWith(`${homeLower}/`)) {
    return `~${file.slice(home.length)}`;
  }
  return file;
}

export function truncateMiddle(value: string, max: number): string {
  if (max <= 0) {
    return "";
  }
  if (displayWidth(value) <= max) {
    return value;
  }
  if (max === 1) {
    return "…";
  }
  const budget = max - 1;
  const headBudget = Math.ceil(budget / 2);
  const tailBudget = Math.floor(budget / 2);
  return `${sliceWidth(value, headBudget)}…${sliceWidthFromEnd(value, tailBudget)}`;
}

export function padStartDisplay(value: string, width: number): string {
  if (width <= 0) {
    return "";
  }
  const w = displayWidth(value);
  if (w >= width) {
    return truncateMiddle(value, width);
  }
  return `${" ".repeat(width - w)}${value}`;
}

function sliceWidth(value: string, max: number): string {
  let width = 0;
  let out = "";
  for (const char of value) {
    const w = isWide(char.codePointAt(0) ?? 0) ? 2 : 1;
    if (width + w > max) {
      break;
    }
    out += char;
    width += w;
  }
  return out;
}

function sliceWidthFromEnd(value: string, max: number): string {
  const chars = [...value];
  let width = 0;
  const taken: string[] = [];
  for (let i = chars.length - 1; i >= 0; i--) {
    const char = chars[i]!;
    const w = isWide(char.codePointAt(0) ?? 0) ? 2 : 1;
    if (width + w > max) {
      break;
    }
    taken.unshift(char);
    width += w;
  }
  return taken.join("");
}

export function cardWidth(columns: number): number {
  return Math.max(40, Math.min(80, columns - 4));
}

export function cycleIndex(current: number, delta: number, length: number): number {
  if (length <= 0) {
    return 0;
  }
  return ((current + delta) % length + length) % length;
}

export function fillLine(width: number): string {
  return " ".repeat(Math.max(0, width));
}

const HINT_KEY = /^(?:tab|esc|enter|shift|ctrl|alt|space|y|n|↑↓|[↑↓]|\/)$/i;

export interface HintSegment {
  text: string;
  key: boolean;
}

export function isHintKey(token: string): boolean {
  return HINT_KEY.test(token);
}

export function parseHintSegments(value: string): HintSegment[] {
  return value.split(/(\s+)/).flatMap((text) => (text ? [{ text, key: isHintKey(text) }] : []));
}

export function dockResultNotice(logs: string[], okMessages: string[], command?: string): string {
  const lines = logs
    .map((line) => line.trim())
    .filter(Boolean)
    .filter((line) => line !== command);
  const last = lines.at(-1) ?? "";
  if (!last || okMessages.includes(last)) {
    return "";
  }
  return last;
}

export function formatAgentMeta(row: DetectResult, t: Messages, homeDir: string, maxLen: number): string {
  const channel =
    row.status === "missing"
      ? t.unknown
      : row.installVia === "official"
        ? t.viaOfficial
        : row.installVia === "npm"
          ? t.viaNpm
          : row.channel;
  const file = row.binaryPath ? homeize(row.binaryPath, homeDir) : t.unknown;
  return truncateMiddle(`${statusLabel(row.status, t)} · ${channel} · ${file}`, maxLen);
}

export function nameColumnWidth(names: string[], width: number): number {
  const longest = Math.max(8, ...names.map(displayWidth), 8);
  const reserved = 1 + 1 + 2 + 12 + 1 + 6;
  const maxName = Math.max(8, width - reserved);
  return Math.min(longest, maxName);
}

export function statusColumnWidth(labels: string[]): number {
  const longest = Math.max(8, ...labels.map((label) => displayWidth(`● ${label}`)));
  return Math.min(14, longest);
}

export function layoutAgentRow(input: {
  name: string;
  statusLabel: string;
  version: string;
  width: number;
  nameWidth: number;
  statusWidth: number;
}): { name: string; status: string; version: string } {
  const name = padDisplay(truncateMiddle(input.name, input.nameWidth), input.nameWidth);
  const status = padDisplay(`● ${input.statusLabel}`, input.statusWidth);
  const prefix = 1 + 1 + input.nameWidth + 2 + input.statusWidth + 1;
  const versionSpace = Math.max(1, input.width - prefix);
  const version = padDisplay(truncateMiddle(input.version, versionSpace), versionSpace);
  return { name, status, version };
}

export function isSelectableAgent(row: Pick<DetectResult, "status">): boolean {
  return row.status === "ready" || row.status === "outdated";
}

export function launchBinName(row: Pick<DetectResult, "id" | "binaryPath">): string {
  if (!row.binaryPath) {
    return row.id;
  }
  const normalized = row.binaryPath.replaceAll("\\", "/");
  return normalized.split("/").pop() || row.id;
}

export function formatLaunchLine(bin: string, args: string[]): string {
  return args.length ? `launch  ${bin} ${args.join(" ")}` : `launch  ${bin}`;
}

export function formatDoctorSummary(report: DoctorReport, t: Messages, width: number): string[] {
  const fit = (value: string) => truncateMiddle(value, Math.max(0, width));
  const lines: string[] = [t.doctorTitle, t.doctorRuntime];
  for (const item of report.runtime) {
    if (item.label === "OS") {
      continue;
    }
    lines.push(fit(`${item.label}  ${item.value}  ${item.ok ? t.doctorOk : t.doctorMissing}`));
  }
  lines.push(t.doctorAgents);
  for (const agent of report.agents) {
    lines.push(fit(`${agent.name}  ${agent.status}  ${agent.version ?? t.unknown}`));
  }
  lines.push(t.doctorPermissions);
  const failed = report.permissions.filter((item) => !item.ok);
  if (failed.length === 0) {
    lines.push(t.doctorOk);
  } else {
    for (const item of failed) {
      lines.push(fit(`${item.path}  ${t.doctorNotWritable}`));
    }
  }
  lines.push(fit(format(t.doctorSearchCount, { count: String(report.searchDirs.length) })));
  return lines;
}
