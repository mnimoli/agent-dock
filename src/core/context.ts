import os from "node:os";
import readline from "node:readline/promises";
import { getMessages, type Messages } from "../i18n/index.js";
import { createExec } from "../platform/exec.js";
import { defaultSearchDirs, isWsl, uniquePaths } from "../platform/paths.js";
import { createWhich } from "../platform/which.js";
import { loadConfig, resolveRuntimeLang, setAgentVia } from "./config.js";
import type { AgentDockConfig, InstallVia, Lang, PlatformCtx } from "./types.js";

export interface AppContext extends PlatformCtx {
  config: AgentDockConfig;
  lang: Lang;
  messages: Messages;
  cwd: string;
  skipConfirm?: boolean;
  inheritOutput?: boolean;
  via?: InstallVia;
  rememberedVia?: InstallVia;
  recordVia?: (id: string, via: InstallVia | undefined) => void;
}

export type AppContextOverrides = Partial<PlatformCtx> & {
  config?: AgentDockConfig;
  cwd?: string;
  skipConfirm?: boolean;
  inheritOutput?: boolean;
};

async function defaultConfirm(message: string, command: string): Promise<boolean> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error(
      "Refusing to run a remote installer without a TTY. Re-run in an interactive terminal.",
    );
  }
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`${message}\n  ${command}\nProceed? [y/N] `);
    return /^y(es)?$/i.test(answer.trim());
  } finally {
    rl.close();
  }
}

export function createPlatformCtx(overrides: Partial<PlatformCtx> = {}): PlatformCtx {
  const env = overrides.env ?? process.env;
  const isWindows = overrides.isWindows ?? process.platform === "win32";
  const homeDir = overrides.homeDir ?? os.homedir();
  const extraPaths = uniquePaths([
    ...(overrides.extraPaths ?? []),
    ...defaultSearchDirs(homeDir, env, isWindows),
  ]);
  const which = overrides.which ?? createWhich(isWindows, env, extraPaths);
  return {
    platform: overrides.platform ?? process.platform,
    isWindows,
    isWsl: overrides.isWsl ?? isWsl(process.platform),
    homeDir,
    extraPaths,
    env,
    exec: overrides.exec ?? createExec(env),
    which,
    confirm: overrides.confirm ?? defaultConfirm,
    log: overrides.log ?? ((message) => {
      process.stdout.write(`${message}\n`);
    }),
  };
}

export function createAppContext(overrides: AppContextOverrides = {}): AppContext {
  const {
    config: configOverride,
    cwd,
    skipConfirm,
    inheritOutput,
    extraPaths: overrideExtras,
    ...platformOverrides
  } = overrides;
  const config = configOverride ?? loadConfig();
  const base = createPlatformCtx({
    ...platformOverrides,
    extraPaths: [...(config.extraPaths ?? []), ...(overrideExtras ?? [])],
  });
  const lang = resolveRuntimeLang(config, base.env);
  const ctx: AppContext = {
    ...base,
    config,
    lang,
    messages: getMessages(lang),
    cwd: cwd ?? process.cwd(),
    skipConfirm,
    inheritOutput,
    recordVia: (id, via) => {
      ctx.config = setAgentVia(id, via);
    },
  };
  return ctx;
}
