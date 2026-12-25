import { runForeground } from "../platform/exec.js";
import type { AgentAdapter, DetectResult, LaunchCtx, LaunchPlan } from "./types.js";

export function resolveLaunch(detected: DetectResult, args: string[], cwd: string): LaunchPlan {
  if (!detected.binaryPath || detected.status === "missing") {
    throw new Error(`Cannot launch ${detected.id}: binary not found.`);
  }
  return {
    bin: detected.binaryPath,
    args,
    cwd,
  };
}

export async function launchAdapter(adapter: AgentAdapter, ctx: LaunchCtx): Promise<number> {
  const detected = await adapter.detect(ctx);
  const plan = resolveLaunch(detected, ctx.args, ctx.cwd);
  return runForeground(ctx.exec, plan.bin, plan.args, plan.cwd);
}
