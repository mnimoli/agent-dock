import path from "node:path";
import { uniquePaths } from "../platform/paths.js";
import { defineAdapter, officialOrNull } from "./define.js";

export const opencodeAdapter = defineAdapter({
  id: "opencode",
  name: "OpenCode",
  binaries: ["opencode"],
  npmPackage: "opencode-ai",
  extraSearchDirs: (ctx) =>
    uniquePaths([
      ctx.env.OPENCODE_INSTALL_DIR,
      ctx.env.XDG_BIN_DIR,
      path.join(ctx.homeDir, "bin"),
      path.join(ctx.homeDir, ".opencode", "bin"),
    ]),
  officialCommand: (ctx) =>
    officialOrNull(
      ctx,
      "https://opencode.ai/install",
      "bash",
      "https://opencode.ai/install",
    ),
});
