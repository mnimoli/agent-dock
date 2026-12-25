import { describe, expect, it, vi } from "vitest";
import { discardPendingStdin, type DrainableStdin } from "../src/platform/tty.js";
import { isTerminalResponse } from "../src/tui/input.js";

describe("isTerminalResponse", () => {
  it("detects cursor position reports after Ink strips ESC", () => {
    expect(isTerminalResponse("[23;79R")).toBe(true);
    expect(isTerminalResponse("\u001b[23;79R")).toBe(true);
    expect(isTerminalResponse("[1;1R")).toBe(true);
  });

  it("detects concatenated leftover CSI reports", () => {
    expect(isTerminalResponse("[23;79R[23;79R")).toBe(true);
    expect(isTerminalResponse("\u001b[23;79R\u001b[24;80R")).toBe(true);
  });

  it("does not treat typed prompt text as a terminal report", () => {
    expect(isTerminalResponse("")).toBe(false);
    expect(isTerminalResponse("/launch")).toBe(false);
    expect(isTerminalResponse("[")).toBe(false);
    expect(isTerminalResponse("23;79R")).toBe(false);
    expect(isTerminalResponse("[23;79")).toBe(false);
  });
});

describe("discardPendingStdin", () => {
  it("is a no-op when stdin is not a TTY", async () => {
    const stdin = { isTTY: false, setRawMode: vi.fn() };
    await discardPendingStdin(stdin, 0);
    expect(stdin.setRawMode).not.toHaveBeenCalled();
  });

  it("drains buffered TTY input and restores cooked mode", async () => {
    const chunks: unknown[] = ["\u001b[23;79R"];
    let raw = false;
    const stdin: DrainableStdin = {
      isTTY: true,
      get isRaw() {
        return raw;
      },
      setRawMode(next) {
        raw = next;
        return stdin;
      },
      read() {
        return chunks.length > 0 ? chunks.shift() : null;
      },
      resume: vi.fn(),
      pause: vi.fn(),
      on: vi.fn(),
      off: vi.fn(),
    };

    await discardPendingStdin(stdin, 0);

    expect(chunks).toEqual([]);
    expect(raw).toBe(false);
    expect(stdin.resume).toHaveBeenCalledOnce();
    expect(stdin.pause).toHaveBeenCalledOnce();
    expect(stdin.off).toHaveBeenCalledOnce();
  });
});
