import { describe, expect, it } from "vitest";
import { format, getMessages, resolveLang, statusLabel } from "../src/i18n/index.js";
import { en } from "../src/i18n/en.js";
import { zh } from "../src/i18n/zh.js";

describe("resolveLang", () => {
  it("treats zh* as Chinese and everything else as English", () => {
    expect(resolveLang("zh")).toBe("zh");
    expect(resolveLang("zh_CN.UTF-8")).toBe("zh");
    expect(resolveLang(undefined, "zh-TW")).toBe("zh");
    expect(resolveLang("en_US.UTF-8")).toBe("en");
    expect(resolveLang(undefined, "C")).toBe("en");
  });
});

describe("format and status labels", () => {
  it("interpolates named placeholders", () => {
    expect(format("Install {name} with {via}", { name: "Codex", via: "npm" })).toBe("Install Codex with npm");
    expect(format("missing {gone}", {})).toBe("missing ");
  });

  it("maps agent status through both locales", () => {
    expect(statusLabel("ready", en)).toBe("ready");
    expect(statusLabel("missing", zh)).toBe("未安装");
    expect(statusLabel("outdated", en)).toBe("outdated");
    expect(statusLabel("error", zh)).toBe("错误");
  });

  it("keeps English and Chinese catalogs aligned", () => {
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
    expect(getMessages("zh")).toBe(zh);
    expect(getMessages("en")).toBe(en);
  });
});
