import fs from "node:fs";
import path from "node:path";
import { parse as parseToml, stringify as stringifyToml } from "smol-toml";
import { z } from "zod";
import { resolveLang } from "../i18n/index.js";
import { configFilePath } from "../platform/paths.js";
import type { AgentDockConfig, DetectResult, InstallVia, Lang } from "./types.js";

const configSchema = z.object({
  lang: z.enum(["en", "zh"]).optional(),
  extraPaths: z.array(z.string()).optional(),
  agents: z.record(z.object({ via: z.enum(["npm", "official"]).optional() })).optional(),
});

export const defaultConfig: AgentDockConfig = {};

export function loadConfig(filePath = configFilePath(), rawFile?: string): AgentDockConfig {
  const raw = rawFile ?? (fs.existsSync(filePath) ? fs.readFileSync(filePath, "utf8") : "");
  if (!raw.trim()) {
    return { ...defaultConfig };
  }
  const parsed = configSchema.safeParse(parseToml(raw));
  if (!parsed.success) {
    throw new Error(`Invalid config at ${filePath}: ${parsed.error.message}`);
  }
  return parsed.data;
}

export function saveConfig(config: AgentDockConfig, filePath = configFilePath()): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const payload: AgentDockConfig = {};
  if (config.lang) {
    payload.lang = config.lang;
  }
  if (config.extraPaths?.length) {
    payload.extraPaths = config.extraPaths;
  }
  if (config.agents && Object.keys(config.agents).length) {
    payload.agents = config.agents;
  }
  fs.writeFileSync(filePath, `${stringifyToml(payload)}\n`);
}

export function rememberedVia(config: AgentDockConfig, id: string): InstallVia | undefined {
  return config.agents?.[id]?.via;
}

export function applyRememberedVia(config: AgentDockConfig, row: DetectResult): DetectResult {
  const via = rememberedVia(config, row.id);
  if (!via || row.status === "missing") {
    return row;
  }
  return { ...row, installVia: via };
}

export function setAgentVia(
  id: string,
  via: InstallVia | undefined,
  filePath = configFilePath(),
): AgentDockConfig {
  const current = loadConfig(filePath);
  const agents = { ...current.agents };
  if (!via) {
    delete agents[id];
  } else {
    agents[id] = { ...agents[id], via };
  }
  const next: AgentDockConfig = {
    ...current,
    agents: Object.keys(agents).length ? agents : undefined,
  };
  saveConfig(next, filePath);
  return next;
}

export function resolveRuntimeLang(config: AgentDockConfig, env: NodeJS.ProcessEnv = process.env): Lang {
  return resolveLang(
    env.AGENTDOCK_LANG ?? config.lang,
    env.LC_ALL ?? env.LC_MESSAGES ?? env.LANG ?? "",
  );
}
