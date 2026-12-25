import { defineAdapter, officialOrNull } from "./define.js";

export const claudeAdapter = defineAdapter({
  id: "claude",
  name: "Claude Code",
  binaries: ["claude"],
  npmPackage: "@anthropic-ai/claude-code",
  preferNpm: true,
  officialCommand: (ctx) =>
    officialOrNull(
      ctx,
      "https://claude.ai/install.sh",
      "bash",
      "https://claude.ai/install.ps1",
    ),
});
