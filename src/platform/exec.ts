import { execa } from "execa";
import type { ExecFn, ExecOptions, ExecResult } from "../core/types.js";
import { discardPendingStdin } from "./tty.js";

export function createExec(baseEnv: NodeJS.ProcessEnv = process.env): ExecFn {
  return async (file: string, args: string[] = [], options: ExecOptions = {}): Promise<ExecResult> => {
    const result = await execa(file, args, {
      cwd: options.cwd,
      shell: options.shell ?? false,
      env: { ...baseEnv, ...options.env },
      stdio: options.inherit ? "inherit" : "pipe",
      reject: options.reject ?? false,
    });
    return {
      stdout: result.stdout ?? "",
      stderr: result.stderr ?? "",
      exitCode: result.exitCode ?? 0,
    };
  };
}

export async function runForeground(
  exec: ExecFn,
  bin: string,
  args: string[],
  cwd: string,
): Promise<number> {
  const result = await exec(bin, args, { cwd, inherit: true, reject: false });
  await discardPendingStdin();
  return result.exitCode;
}
