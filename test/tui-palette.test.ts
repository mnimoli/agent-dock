import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en.js";
import { zh } from "../src/i18n/zh.js";
import {
  commandExtras,
  filterPaletteCommands,
  isSlashMenu,
  paletteCommands,
  parsePaletteQuery,
  splitArgs,
} from "../src/tui/palette.js";

const commands = paletteCommands(en, "Claude Code");
const catalog = ["agent", "launch", "install", "update", "uninstall", "doctor"];
const selectedCatalog = ["launch", "update", "uninstall", "doctor"];
const idleCatalog = ["doctor"];

describe("parsePaletteQuery", () => {
  it("treats a leading slash as optional prefix", () => {
    expect(parsePaletteQuery("/launch")).toEqual({ cmd: "launch", extra: [] });
    expect(parsePaletteQuery("launch")).toEqual({ cmd: "launch", extra: [] });
    expect(parsePaletteQuery("/")).toEqual({ cmd: "", extra: [] });
    expect(parsePaletteQuery("")).toEqual({ cmd: "", extra: [] });
  });

  it("splits /launch extras on whitespace", () => {
    expect(parsePaletteQuery("/launch --resume")).toEqual({ cmd: "launch", extra: ["--resume"] });
    expect(parsePaletteQuery("launch --resume session")).toEqual({
      cmd: "launch",
      extra: ["--resume", "session"],
    });
  });

  it("keeps /agent extras for the picker search", () => {
    expect(parsePaletteQuery("/agent claude")).toEqual({ cmd: "agent", extra: ["claude"] });
    expect(parsePaletteQuery("/agent Claude Code")).toEqual({
      cmd: "agent",
      extra: ["Claude", "Code"],
    });
  });
});

describe("filterPaletteCommands", () => {
  it("returns the selected-agent catalog for an empty or slash-only query", () => {
    expect(filterPaletteCommands(commands, "").map((item) => item.id)).toEqual(selectedCatalog);
    expect(filterPaletteCommands(commands, "/").map((item) => item.id)).toEqual(selectedCatalog);
  });

  it("matches id, slash name, and keywords", () => {
    expect(filterPaletteCommands(commands, "/lau").map((item) => item.id)).toEqual(["launch"]);
    expect(filterPaletteCommands(commands, "update").map((item) => item.id)).toEqual(["update"]);
    expect(filterPaletteCommands(commands, "诊断").map((item) => item.id)).toEqual(["doctor"]);
    expect(filterPaletteCommands(commands, "start").map((item) => item.id)).toEqual(["launch"]);
    expect(filterPaletteCommands(commands, "/quit").map((item) => item.id)).toEqual([]);
    expect(filterPaletteCommands(commands, "卸载").map((item) => item.id)).toEqual(["uninstall"]);
  });

  it("still matches launch when extra args follow the command", () => {
    expect(filterPaletteCommands(commands, "/launch --resume").map((item) => item.id)).toEqual(["launch"]);
  });

  it("hides agent-scoped commands until an agent is selected", () => {
    expect(filterPaletteCommands(commands, "/", { hasAgent: false }).map((item) => item.id)).toEqual(idleCatalog);
    expect(filterPaletteCommands(commands, "/launch", { hasAgent: false }).map((item) => item.id)).toEqual([]);
    expect(filterPaletteCommands(commands, "/agent", { hasAgent: false }).map((item) => item.id)).toEqual([]);
  });

  it("hides install once an agent is already selected", () => {
    expect(filterPaletteCommands(commands, "/", { hasAgent: true }).map((item) => item.id)).not.toContain("install");
    expect(filterPaletteCommands(commands, "/install", { hasAgent: true }).map((item) => item.id)).toEqual([]);
    expect(filterPaletteCommands(commands, "/install", { hasAgent: false }).map((item) => item.id)).toEqual([]);
  });

  it("keeps select-agent out of the slash menu", () => {
    expect(filterPaletteCommands(commands, "/", { hasAgent: true }).map((item) => item.id)).not.toContain("agent");
    expect(filterPaletteCommands(commands, "/agent", { hasAgent: true }).map((item) => item.id)).toEqual([]);
    expect(commands.find((item) => item.id === "agent")?.showInPalette).toBe(false);
  });
});

describe("commandExtras", () => {
  it("keeps extras only for launch", () => {
    expect(commandExtras("launch", "/launch --resume")).toEqual(["--resume"]);
    expect(commandExtras("agent", "/agent claude")).toEqual([]);
    expect(commandExtras("install", "/install --resume")).toEqual([]);
    expect(commandExtras("update", "/update --resume")).toEqual([]);
    expect(commandExtras("uninstall", "/uninstall --force")).toEqual([]);
    expect(commandExtras("doctor", "/doctor --resume")).toEqual([]);
  });
});

describe("isSlashMenu", () => {
  it("opens the command list only when the prompt starts with /", () => {
    expect(isSlashMenu("/")).toBe(true);
    expect(isSlashMenu("/launch --resume")).toBe(true);
    expect(isSlashMenu("")).toBe(false);
    expect(isSlashMenu("--resume")).toBe(false);
  });
});

describe("splitArgs", () => {
  it("tokenizes a draft line", () => {
    expect(splitArgs("  --resume   abc  ")).toEqual(["--resume", "abc"]);
    expect(splitArgs("")).toEqual([]);
  });
});

describe("paletteCommands", () => {
  it("exposes remaining commands and interpolates the highlighted agent name", () => {
    const zhCommands = paletteCommands(zh, "Claude Code");
    expect(commands.map((item) => item.id)).toEqual(catalog);
    expect(commands.find((item) => item.id === "launch")?.title).toBe("Launch Claude Code");
    expect(commands.find((item) => item.id === "uninstall")?.title).toBe("Uninstall Claude Code");
    expect(commands.find((item) => item.id === "install")?.showInPalette).toBe(false);
    expect(commands.find((item) => item.id === "launch")?.requiresAgent).toBe(true);
    expect(commands.find((item) => item.id === "agent")?.requiresAgent).toBeFalsy();
    expect(commands.find((item) => item.id === "doctor")?.requiresAgent).toBeFalsy();
    expect(commands.find((item) => item.id === "agent")?.showInPalette).toBe(false);
    expect(commands.find((item) => item.id === "agent")?.slash).toBe("/agent");
    expect(commands.find((item) => item.id === "agent")?.title).toBe("Select agent");
    expect(zhCommands.find((item) => item.id === "uninstall")?.title).toBe("卸载 Claude Code");
    expect(zhCommands.find((item) => item.id === "agent")?.title).toBe("选择智能体");
  });
});

describe("command copy", () => {
  it("points people at tab to pick an agent", () => {
    expect(en.tuiPromptPlaceholder).toBe("type / to choose a command");
    expect(zh.tuiPromptPlaceholder).toBe("输入 / 选择命令");
    expect(en.tuiHintTab).toBe("tab agent");
    expect(zh.tuiHintTab).toBe("tab 智能体");
    expect(en.tuiAgentBarHint).toContain("enter");
    expect(en.tuiSelectAgent).toBe("Select agent");
    expect(zh.tuiSelectAgent).toBe("选择智能体");
    expect(en.tuiNoAgent).toBe("No agent selected");
    expect(zh.tuiNoAgent).toBe("未选择智能体");
    expect(en.tuiHintEsc).toBe("esc quit");
    expect(zh.tuiHintEsc).toBe("esc 退出");
    expect(en.confirmQuit).toBe("Quit AgentDock?");
    expect(zh.confirmQuit).toBe("退出 AgentDock？");
    expect(en.paletteAgents).toBe("Select agent");
    expect(zh.paletteAgents).toBe("选择智能体");
    expect(en.paletteUninstall).toContain("{name}");
    expect(zh.paletteUninstall).toContain("{name}");
  });
});
