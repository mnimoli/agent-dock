import { resolveRuntimeLang } from "../src/core/config.js";
import type { AppContext } from "../src/core/context.js";
import type { AgentDockConfig, ExecFn, InstallVia, PlatformCtx } from "../src/core/types.js";
import { getMessages } from "../src/i18n/index.js";
import { lookOnPath } from "../src/platform/which.js";

export interface FakeExecCall {
  file: string;
  args: string[];
}

export function createFakeCtx(overrides: Partial<PlatformCtx> & {
  execImpl?: ExecFn;
  binaries?: Record<string, string>;
} = {}): { ctx: PlatformCtx; calls: FakeExecCall[] } {
  const calls: FakeExecCall[] = [];
  const isWindows = overrides.isWindows ?? false;
  const homeDir = overrides.homeDir ?? "/tmp/agentdock-home";
  const extraPaths = overrides.extraPaths ?? [];
  const env = overrides.env ?? { PATH: extraPaths.join(isWindows ? ";" : ":") };
  const binaries = overrides.binaries ?? {};

  const which = overrides.which ?? ((name: string, extra: string[] = []) => {
    if (binaries[name]) {
      return binaries[name];
    }
    return lookOnPath(name, [...extra, ...extraPaths], isWindows, env);
  });

  const exec: ExecFn = overrides.execImpl ?? (async (file, args = []) => {
    calls.push({ file, args });
    return { stdout: "1.2.3", stderr: "", exitCode: 0 };
  });

  return {
    calls,
    ctx: {
      platform: overrides.platform ?? (isWindows ? "win32" : "linux"),
      isWindows,
      isWsl: overrides.isWsl ?? false,
      homeDir,
      extraPaths,
      env,
      exec,
      which,
      confirm: overrides.confirm ?? (async () => true),
      log: overrides.log ?? (() => undefined),
    },
  };
}

export function createFakeAppContext(
  overrides: Partial<PlatformCtx> & {
    execImpl?: ExecFn;
    binaries?: Record<string, string>;
    config?: AgentDockConfig;
    cwd?: string;
    skipConfirm?: boolean;
    inheritOutput?: boolean;
    via?: InstallVia;
    rememberedVia?: InstallVia;
    recordVia?: (id: string, via: InstallVia | undefined) => void;
    logs?: string[];
  } = {},
): { ctx: AppContext; calls: FakeExecCall[] } {
  const logs = overrides.logs ?? [];
  const { ctx, calls } = createFakeCtx({
    ...overrides,
    log: overrides.log ?? ((message) => {
      logs.push(message);
    }),
  });
  const config = overrides.config ?? {};
  const lang = resolveRuntimeLang(config, ctx.env);
  return {
    calls,
    ctx: {
      ...ctx,
      config,
      lang,
      messages: getMessages(lang),
      cwd: overrides.cwd ?? "/work",
      skipConfirm: overrides.skipConfirm ?? true,
      inheritOutput: overrides.inheritOutput ?? false,
      via: overrides.via,
      rememberedVia: overrides.rememberedVia,
      recordVia: overrides.recordVia,
    },
  };
}
