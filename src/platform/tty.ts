export interface DrainableStdin {
  isTTY?: boolean;
  isRaw?: boolean;
  setRawMode?: (mode: boolean) => unknown;
  read?: () => unknown;
  resume?: () => unknown;
  pause?: () => unknown;
  on?: (event: string, listener: (...args: unknown[]) => void) => unknown;
  off?: (event: string, listener: (...args: unknown[]) => void) => unknown;
}

export async function discardPendingStdin(
  stdin: DrainableStdin = process.stdin,
  settleMs = 40,
): Promise<void> {
  if (!stdin.isTTY || typeof stdin.setRawMode !== "function") {
    return;
  }
  const wasRaw = stdin.isRaw === true;
  stdin.setRawMode(true);

  const discard = () => {
    if (typeof stdin.read !== "function") {
      return;
    }
    while (stdin.read() !== null) {
      // Drop leftover DSR / mouse / focus reports from a child TUI.
    }
  };

  const onData = () => {
    discard();
  };
  stdin.on?.("data", onData);
  stdin.resume?.();
  discard();

  if (settleMs > 0) {
    await new Promise<void>((resolve) => {
      setTimeout(resolve, settleMs);
    });
    discard();
  }

  stdin.off?.("data", onData);
  stdin.pause?.();
  if (!wasRaw) {
    stdin.setRawMode(false);
  }
}
