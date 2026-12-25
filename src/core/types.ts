export type AgentStatus = "missing" | "ready" | "outdated" | "error";
export type InstallChannel = "native" | "npm" | "brew" | "scoop" | "unknown";
export type InstallVia = "npm" | "official";
export type Lang = "en" | "zh";
export type InstallAction = "install" | "update";

export interface ShellCommand {
  file: string;
  args: string[];
  shell?: boolean;
  display: string;
  remoteScriptUrl?: string;
  scriptShell?: string;
}

export interface ExecResult {
  stdout: string;
  stderr: string;
  exitCode: number;
}

export interface ExecOptions {
  cwd?: string;
  shell?: boolean;
  inherit?: boolean;
  env?: NodeJS.ProcessEnv;
  reject?: boolean;
}

export type ExecFn = (
  file: string,
  args?: string[],
  options?: ExecOptions,
) => Promise<ExecResult>;

export type WhichFn = (name: string, extraPaths?: string[]) => string | undefined;

export interface PlatformCtx {
  platform: NodeJS.Platform;
  isWindows: boolean;
  isWsl: boolean;
  homeDir: string;
  extraPaths: string[];
  env: NodeJS.ProcessEnv;
  exec: ExecFn;
  which: WhichFn;
  confirm: (message: string, command: string) => Promise<boolean>;
  log: (message: string) => void;
}

export interface DetectResult {
  id: string;
  name: string;
  status: AgentStatus;
  version?: string;
  latestVersion?: string;
  binaryPath?: string;
  channel: InstallChannel;
  installVia?: InstallVia;
  error?: string;
}

export interface InstallCtx extends PlatformCtx {
  lang?: Lang;
  preferNpm?: boolean;
  skipConfirm?: boolean;
  checkLatest?: boolean;
  inheritOutput?: boolean;
  via?: InstallVia;
  rememberedVia?: InstallVia;
  recordVia?: (id: string, via: InstallVia | undefined) => void;
  fetchImpl?: typeof fetch;
}

export interface LaunchCtx extends PlatformCtx {
  args: string[];
  cwd: string;
}

export interface AgentAdapter {
  id: string;
  name: string;
  binaries: string[];
  npmPackage?: string;
  extraSearchDirs?: (ctx: PlatformCtx) => string[];
  preferNpm?: boolean;
  officialCommand: (ctx: PlatformCtx, action: InstallAction) => ShellCommand | null;
  detect: (ctx: PlatformCtx) => Promise<DetectResult>;
  install: (ctx: InstallCtx) => Promise<void>;
  update: (ctx: InstallCtx) => Promise<void>;
  uninstall: (ctx: InstallCtx) => Promise<void>;
  launch: (ctx: LaunchCtx) => Promise<number>;
}

export interface AgentDockConfig {
  lang?: Lang;
  extraPaths?: string[];
  agents?: Record<string, { via?: InstallVia }>;
}

export interface LaunchPlan {
  bin: string;
  args: string[];
  cwd: string;
}
