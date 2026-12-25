import { defineAdapter, officialOrNull } from "./define.js";

export const codexAdapter = defineAdapter({
  id: "codex",
  name: "Codex",
  binaries: ["codex"],
  npmPackage: "@openai/codex",
  preferNpm: true,
  officialCommand: (ctx) =>
    officialOrNull(
      ctx,
      "https://chatgpt.com/codex/install.sh",
      "sh",
      "https://chatgpt.com/codex/install.ps1",
    ),
});
