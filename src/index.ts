export { createDefaultRegistry, builtinAdapters, defineAdapter } from "./adapters/index.js";
export { parseInstallVia, splitLaunchArgs } from "./core/args.js";
export { detectAllAgents } from "./core/commands.js";
export { applyRememberedVia, loadConfig, resolveRuntimeLang } from "./core/config.js";
export { createAppContext, createPlatformCtx } from "./core/context.js";
export { detectAdapter, inferChannel, parseVersion, compareVersions, resolveBinary } from "./core/detector.js";
export { installAdapter, updateAdapter, uninstallAdapter, previewInstall, previewUpdate, previewUninstall } from "./core/installer.js";
export { resolveLaunch, launchAdapter } from "./core/launcher.js";
export { AdapterRegistry } from "./core/registry.js";
export type {
  AgentAdapter,
  AgentDockConfig,
  DetectResult,
  InstallChannel,
  LaunchPlan,
  PlatformCtx,
} from "./core/types.js";
