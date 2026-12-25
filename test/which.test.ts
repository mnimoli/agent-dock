import { chmod, mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { lookOnPath, splitPathEnv } from "../src/platform/which.js";

describe("PATH scanning", () => {
  it("splits unix and windows PATH values", () => {
    expect(splitPathEnv({ PATH: "/usr/bin:/opt/bin" }, false)).toEqual(["/usr/bin", "/opt/bin"]);
    expect(splitPathEnv({ Path: "C:\\bin;D:\\tools" }, true)).toEqual(["C:\\bin", "D:\\tools"]);
  });

  it("finds an executable in extra dirs before later PATH entries", async () => {
    const root = await mkdtemp(path.join(tmpdir(), "agentdock-which-"));
    const first = path.join(root, "first");
    const second = path.join(root, "second");
    await mkdir(first);
    await mkdir(second);
    const hit = path.join(first, "codex");
    await writeFile(hit, "#!/bin/sh\n");
    await chmod(hit, 0o755);
    await writeFile(path.join(second, "codex"), "#!/bin/sh\n");
    await chmod(path.join(second, "codex"), 0o755);

    expect(lookOnPath("codex", [first, second], false)).toBe(hit);
  });
});
