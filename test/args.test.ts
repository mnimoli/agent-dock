import { describe, expect, it } from "vitest";
import { parseInstallVia, splitLaunchArgs } from "../src/core/args.js";

describe("parseInstallVia", () => {
  it("accepts npm and official, ignoring case", () => {
    expect(parseInstallVia(undefined)).toBeUndefined();
    expect(parseInstallVia("npm")).toBe("npm");
    expect(parseInstallVia("Official")).toBe("official");
  });

  it("rejects unknown methods", () => {
    expect(() => parseInstallVia("brew")).toThrow(/Unknown install method "brew"/);
  });
});

describe("splitLaunchArgs", () => {
  it("forwards args after -- and otherwise keeps the list", () => {
    expect(splitLaunchArgs(["--resume", "abc"])).toEqual(["--resume", "abc"]);
    expect(splitLaunchArgs(["--", "--resume", "abc"])).toEqual(["--resume", "abc"]);
    expect(splitLaunchArgs([])).toEqual([]);
  });
});
