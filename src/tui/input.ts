const CSI_LEFTOVER = /^(?:\[[\x30-\x3f]*[\x20-\x2f]*[\x40-\x7e])+$/;

export function isTerminalResponse(input: string): boolean {
  if (!input) {
    return false;
  }
  return CSI_LEFTOVER.test(input.replaceAll("\u001b", ""));
}
