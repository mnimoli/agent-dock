import { format, type Messages } from "../i18n/index.js";

export type PaletteCommandId =
  | "agent"
  | "launch"
  | "install"
  | "update"
  | "uninstall"
  | "doctor";

export interface PaletteCommand {
  id: PaletteCommandId;
  slash: `/${PaletteCommandId}`;
  title: string;
  keywords: string[];
  requiresAgent?: boolean;
  showInPalette?: boolean;
}

export interface ParsedPaletteQuery {
  cmd: string;
  extra: string[];
}

export function splitArgs(raw: string): string[] {
  return raw.trim().split(/\s+/).filter(Boolean);
}

export function parsePaletteQuery(raw: string): ParsedPaletteQuery {
  const trimmed = raw.trim();
  const body = trimmed.startsWith("/") ? trimmed.slice(1) : trimmed;
  const tokens = splitArgs(body);
  return {
    cmd: (tokens[0] ?? "").toLowerCase(),
    extra: tokens.slice(1),
  };
}

export function paletteCommands(t: Messages, agentName: string): PaletteCommand[] {
  return [
    {
      id: "agent",
      slash: "/agent",
      title: t.paletteAgents,
      keywords: ["agent", "agents", "switch", "select", "切换"],
      showInPalette: false,
    },
    {
      id: "launch",
      slash: "/launch",
      title: format(t.paletteLaunch, { name: agentName }),
      keywords: ["launch", "start", "run", "启动"],
      requiresAgent: true,
    },
    {
      id: "install",
      slash: "/install",
      title: format(t.paletteInstall, { name: agentName }),
      keywords: ["install", "add", "安装"],
      requiresAgent: true,
      showInPalette: false,
    },
    {
      id: "update",
      slash: "/update",
      title: format(t.paletteUpdate, { name: agentName }),
      keywords: ["update", "upgrade", "更新"],
      requiresAgent: true,
    },
    {
      id: "uninstall",
      slash: "/uninstall",
      title: format(t.paletteUninstall, { name: agentName }),
      keywords: ["uninstall", "remove", "delete", "卸载"],
      requiresAgent: true,
    },
    {
      id: "doctor",
      slash: "/doctor",
      title: t.paletteDoctor,
      keywords: ["doctor", "diag", "diagnose", "诊断"],
    },
  ];
}

export function filterPaletteCommands(
  commands: PaletteCommand[],
  query: string,
  options: { hasAgent?: boolean } = {},
): PaletteCommand[] {
  const hasAgent = options.hasAgent ?? true;
  const visible = commands.filter((command) => {
    if (command.showInPalette === false) {
      return false;
    }
    if (!hasAgent && command.requiresAgent) {
      return false;
    }
    return true;
  });
  const { cmd } = parsePaletteQuery(query);
  if (!cmd) {
    return visible;
  }
  return visible.filter((command) => matchesCommand(command, cmd));
}

function matchesCommand(command: PaletteCommand, token: string): boolean {
  if (command.id.startsWith(token) || command.slash.slice(1).startsWith(token)) {
    return true;
  }
  return command.keywords.some((keyword) => keyword.toLowerCase().startsWith(token));
}

export function commandExtras(id: PaletteCommandId, query: string): string[] {
  if (id !== "launch") {
    return [];
  }
  return parsePaletteQuery(query).extra;
}

export function isSlashMenu(query: string): boolean {
  return query.startsWith("/");
}
