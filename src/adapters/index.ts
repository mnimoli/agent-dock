import { AdapterRegistry } from "../core/registry.js";
import { claudeAdapter } from "./claude.js";
import { codexAdapter } from "./codex.js";
import { opencodeAdapter } from "./opencode.js";

export { claudeAdapter } from "./claude.js";
export { codexAdapter } from "./codex.js";
export { opencodeAdapter } from "./opencode.js";
export { defineAdapter } from "./define.js";

export const builtinAdapters = [codexAdapter, claudeAdapter, opencodeAdapter];

export function createDefaultRegistry(): AdapterRegistry {
  return new AdapterRegistry(builtinAdapters);
}
