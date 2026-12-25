import { describe, expect, it } from "vitest";
import { en } from "../src/i18n/en.js";
import {
  cardWidth,
  cycleIndex,
  displayWidth,
  dockResultNotice,
  formatAgentMeta,
  formatDoctorSummary,
  formatLaunchLine,
  homeize,
  isSelectableAgent,
  launchBinName,
  layoutAgentRow,
  padDisplay,
  padStartDisplay,
  parseHintSegments,
  truncateMiddle,
} from "../src/tui/format.js";
import { bannerWidth, logoBanner } from "../src/tui/logo.js";

describe("homeize", () => {
  it("replaces the home directory prefix with a tilde", () => {
    expect(homeize("/home/chensc/workspace/AgentDock", "/home/chensc")).toBe("~/workspace/AgentDock");
    expect(homeize("/home/chensc", "/home/chensc")).toBe("~");
    expect(homeize("/home/chensc/", "/home/chensc")).toBe("~");
  });

  it("normalizes Windows separators and ignores home drive case", () => {
    expect(homeize("C:\\Users\\Chen\\bin\\codex", "C:\\Users\\Chen")).toBe("~/bin/codex");
    expect(homeize("c:\\Users\\Chen\\bin\\codex", "C:\\Users\\Chen")).toBe("~/bin/codex");
  });

  it("leaves unrelated paths unchanged aside from separators", () => {
    expect(homeize("/opt/bins/claude", "/home/chensc")).toBe("/opt/bins/claude");
    expect(homeize("", "/home/chensc")).toBe("");
  });
});

describe("truncateMiddle", () => {
  it("keeps short strings intact", () => {
    expect(truncateMiddle("codex", 10)).toBe("codex");
  });

  it("inserts an ellipsis when the string exceeds max display width", () => {
    expect(truncateMiddle("abcdefghijklmnopqrstuvwxyz", 9)).toBe("abcd…wxyz");
    expect(truncateMiddle("ready · npm · ~/very/long/path/to/bin", 16).includes("…")).toBe(true);
    expect(displayWidth(truncateMiddle("ready · npm · ~/very/long/path/to/bin", 16))).toBe(16);
  });

  it("handles tiny budgets", () => {
    expect(truncateMiddle("abcdef", 0)).toBe("");
    expect(truncateMiddle("abcdef", 1)).toBe("…");
  });
});

describe("layout helpers", () => {
  it("pads by display width so CJK labels align", () => {
    expect(padDisplay("就绪", 6)).toBe("就绪  ");
    expect(displayWidth(padDisplay("就绪", 6))).toBe(6);
    expect(padStartDisplay("yes", 6)).toBe("   yes");
  });

  it("cycles indices with wraparound", () => {
    expect(cycleIndex(0, -1, 3)).toBe(2);
    expect(cycleIndex(2, 1, 3)).toBe(0);
    expect(cycleIndex(1, 5, 3)).toBe(0);
    expect(cycleIndex(0, 1, 0)).toBe(0);
  });

  it("clamps the agent card width", () => {
    expect(cardWidth(40)).toBe(40);
    expect(cardWidth(80)).toBe(76);
    expect(cardWidth(200)).toBe(80);
  });

  it("truncates overflowing padDisplay values instead of overflowing", () => {
    expect(displayWidth(padDisplay("ready · npm · ~/very/long/path/bin/claude", 20))).toBe(20);
    expect(padDisplay("ready · npm · ~/very/long/path/bin/claude", 20).includes("…")).toBe(true);
  });

  it("lays out a row so name + status + version fill the card width", () => {
    const row = layoutAgentRow({
      name: "Claude Code",
      statusLabel: "ready",
      version: "2.1.278",
      width: 56,
      nameWidth: 14,
      statusWidth: 10,
    });
    expect(displayWidth(`▎ ${row.name}  ${row.status} ${row.version}`)).toBe(56);
  });

  it("formats a truncated agent meta line", () => {
    const meta = formatAgentMeta(
      {
        id: "claude",
        name: "Claude Code",
        status: "ready",
        version: "2.1.278",
        binaryPath: "/home/chensc/.nvm/versions/node/v24.18.0/bin/claude",
        channel: "npm",
      },
      en,
      "/home/chensc",
      28,
    );
    expect(meta.startsWith("ready · npm · ")).toBe(true);
    expect(displayWidth(meta)).toBeLessThanOrEqual(28);
  });

  it("prefers the remembered install via over the inferred channel", () => {
    const meta = formatAgentMeta(
      {
        id: "opencode",
        name: "OpenCode",
        status: "ready",
        binaryPath: "/home/chensc/.opencode/bin/opencode",
        channel: "native",
        installVia: "official",
      },
      en,
      "/home/chensc",
      80,
    );
    expect(meta).toContain("official");
    expect(meta).not.toContain("native");
  });
});

describe("isSelectableAgent", () => {
  it("allows ready and outdated installs, but not missing or error", () => {
    expect(isSelectableAgent({ status: "ready" })).toBe(true);
    expect(isSelectableAgent({ status: "outdated" })).toBe(true);
    expect(isSelectableAgent({ status: "missing" })).toBe(false);
    expect(isSelectableAgent({ status: "error" })).toBe(false);
  });
});

describe("dockResultNotice", () => {
  it("ignores the ran command and success lines so the home tip can return", () => {
    expect(
      dockResultNotice(
        ["npm install -g opencode-ai", "Install finished."],
        ["Install finished.", "Update finished.", "Uninstall finished."],
        "npm install -g opencode-ai",
      ),
    ).toBe("");
  });

  it("keeps the last error after a failed command", () => {
    expect(
      dockResultNotice(
        ["npm install -g opencode-ai", "npm is not available. Install Node.js/npm or use the official installer."],
        ["Install finished."],
        "npm install -g opencode-ai",
      ),
    ).toBe("npm is not available. Install Node.js/npm or use the official installer.");
  });
});

describe("launch line", () => {
  it("uses the binary basename and optional args", () => {
    expect(launchBinName({ id: "claude", binaryPath: "/home/me/.local/bin/claude" })).toBe("claude");
    expect(formatLaunchLine("claude", [])).toBe("launch  claude");
    expect(formatLaunchLine("claude", ["--resume"])).toBe("launch  claude --resume");
  });
});

describe("formatDoctorSummary", () => {
  it("fits a compact card and omits full search paths", () => {
    const lines = formatDoctorSummary(
      {
        runtime: [
          { label: "Node", value: "v22.0.0", ok: true },
          { label: "npm", value: "missing", ok: false },
          { label: "curl", value: "/usr/bin/curl", ok: true },
          { label: "OS", value: "linux x64", ok: true },
        ],
        searchDirs: ["/usr/bin", "/home/me/.local/bin"],
        agents: [{ id: "claude", name: "Claude Code", status: "ready", version: "2.1.0" }],
        permissions: [
          { path: "/home/me/.local/bin", ok: true },
          { path: "/home/me/bin", ok: false },
        ],
      },
      en,
      40,
    );
    expect(lines[0]).toBe("AgentDock doctor");
    expect(lines.some((line) => line.includes("OS"))).toBe(false);
    expect(lines.some((line) => /Search directories\s+2/.test(line))).toBe(true);
    expect(lines.some((line) => line.includes("/home/me/bin"))).toBe(true);
    expect(lines.some((line) => line.trim() === "/usr/bin" || line.trim() === "/home/me/.local/bin")).toBe(false);
    expect(lines.every((line) => displayWidth(line) <= 40)).toBe(true);
  });
});

describe("parseHintSegments", () => {
  it("marks shortcut keys and keeps surrounding labels", () => {
    expect(parseHintSegments("tab agent   esc quit")).toEqual([
      { text: "tab", key: true },
      { text: " ", key: false },
      { text: "agent", key: false },
      { text: "   ", key: false },
      { text: "esc", key: true },
      { text: " ", key: false },
      { text: "quit", key: false },
    ]);
  });

  it("highlights enter, arrows, slash, and y/n without matching ordinary words", () => {
    expect(parseHintSegments("↑↓ select   enter run").filter((part) => part.key).map((part) => part.text)).toEqual([
      "↑↓",
      "enter",
    ]);
    expect(parseHintSegments("Type / to choose a command").filter((part) => part.key).map((part) => part.text)).toEqual([
      "/",
    ]);
    expect(parseHintSegments("y Yes   n No").filter((part) => part.key).map((part) => part.text)).toEqual(["y", "n"]);
    expect(parseHintSegments("select a command").some((part) => part.key)).toBe(false);
    expect(parseHintSegments("Press Enter to continue").filter((part) => part.key).map((part) => part.text)).toEqual([
      "Enter",
    ]);
  });
});

describe("logo banner", () => {
  it("keeps every banner row the same width", () => {
    const rows = logoBanner();
    expect(rows).toHaveLength(5);
    const widths = rows.map((row) => displayWidth(row.left) + displayWidth(row.right));
    expect(new Set(widths).size).toBe(1);
    expect(bannerWidth()).toBeLessThan(LOGO_SAFE_WIDTH);
    expect(bannerWidth()).toBeGreaterThan(40);
  });
});

const LOGO_SAFE_WIDTH = 70;
