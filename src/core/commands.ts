import { applyRememberedVia, rememberedVia } from "./config.js";
import { UserCancelledError, listInstallMethods, type InstallMethod } from "./installer.js";
import type { AppContext } from "./context.js";
import { detectAdapter } from "./detector.js";
import type { DetectResult, InstallVia } from "./types.js";
import type { AdapterRegistry } from "./registry.js";
import { formatDoctorReport, collectDoctorReport } from "./doctor.js";
import { format, statusLabel } from "../i18n/index.js";
import readline from "node:readline/promises";

function pad(value: string, width: number): string {
  return value.padEnd(width);
}

export async function detectAllAgents(ctx: AppContext, registry: AdapterRegistry): Promise<DetectResult[]> {
  const rows = await Promise.all(registry.all().map((adapter) => detectAdapter(adapter, ctx)));
  return rows.map((row) => applyRememberedVia(ctx.config, row));
}

export function formatDetectTable(ctx: AppContext, rows: DetectResult[]): string {
  const t = ctx.messages;
  const headers = [t.listHeaderAgent, t.listHeaderStatus, t.listHeaderVersion, t.listHeaderChannel, t.listHeaderPath];
  const body = rows.map((row) => [
    row.name,
    statusLabel(row.status, t),
    row.version ?? t.unknown,
    row.status === "missing" ? t.unknown : row.installVia ?? row.channel,
    row.binaryPath ?? t.unknown,
  ]);
  const widths = headers.map((header, i) =>
    Math.max(header.length, ...body.map((line) => line[i]?.length ?? 0), 8),
  );
  const render = (cols: string[]) => cols.map((col, i) => pad(col, widths[i] ?? 8)).join("  ");
  return [render(headers), ...body.map(render)].join("\n");
}

export async function runList(ctx: AppContext, registry: AdapterRegistry): Promise<number> {
  ctx.log(formatDetectTable(ctx, await detectAllAgents(ctx, registry)));
  return 0;
}

function reportCommandError(ctx: AppContext, err: unknown): void {
  if (err instanceof UserCancelledError) {
    ctx.log(ctx.messages.cancelled);
    return;
  }
  ctx.log(err instanceof Error ? err.message : String(err));
}

async function promptInstallVia(ctx: AppContext, name: string, methods: InstallMethod[]): Promise<InstallVia> {
  const lines = methods
    .map((method, index) => `  ${index + 1}) ${method.via.padEnd(10)} ${method.command.display}`)
    .join("\n");
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const answer = await rl.question(`${format(ctx.messages.chooseInstall, { name })}\n${lines}\n[1-${methods.length}]: `);
    const index = Number.parseInt(answer.trim(), 10) - 1;
    const chosen = methods[index];
    if (!chosen) {
      throw new UserCancelledError("cancelled");
    }
    return chosen.via;
  } finally {
    rl.close();
  }
}

export async function runInstall(
  ctx: AppContext,
  registry: AdapterRegistry,
  id: string,
  via?: InstallVia,
): Promise<number> {
  try {
    const adapter = registry.require(id);
    const methods = listInstallMethods(adapter, ctx);
    let chosen = via;
    if (
      !chosen &&
      methods.length > 1 &&
      !ctx.skipConfirm &&
      process.stdin.isTTY &&
      process.stdout.isTTY
    ) {
      chosen = await promptInstallVia(ctx, adapter.name, methods);
    }
    await adapter.install({ ...ctx, via: chosen });
    ctx.log(ctx.messages.installOk);
    return 0;
  } catch (err) {
    reportCommandError(ctx, err);
    return 1;
  }
}

export async function runUpdate(
  ctx: AppContext,
  registry: AdapterRegistry,
  id?: string,
): Promise<number> {
  const adapters = id ? [registry.require(id)] : registry.all();
  let failed = false;
  for (const adapter of adapters) {
    try {
      const detected = await detectAdapter(adapter, ctx);
      if (!id && detected.status === "missing") {
        ctx.log(format(ctx.messages.updateSkipMissing, { id: adapter.id }));
        continue;
      }
      await adapter.update({
        ...ctx,
        checkLatest: true,
        rememberedVia: rememberedVia(ctx.config, adapter.id),
      });
      ctx.log(ctx.messages.updateOk);
    } catch (err) {
      reportCommandError(ctx, err);
      if (err instanceof UserCancelledError) {
        return 1;
      }
      failed = true;
    }
  }
  return failed ? 1 : 0;
}

export async function runUninstall(
  ctx: AppContext,
  registry: AdapterRegistry,
  id: string,
): Promise<number> {
  try {
    const adapter = registry.require(id);
    await adapter.uninstall({ ...ctx, rememberedVia: rememberedVia(ctx.config, id) });
    ctx.log(ctx.messages.uninstallOk);
    return 0;
  } catch (err) {
    reportCommandError(ctx, err);
    return 1;
  }
}

export async function runWithLogs(
  ctx: AppContext,
  task: (ctx: AppContext) => Promise<number>,
): Promise<{ code: number; logs: string[] }> {
  const logs: string[] = [];
  const next: AppContext = {
    ...ctx,
    skipConfirm: true,
    inheritOutput: false,
    log: (message) => {
      logs.push(message);
    },
  };
  const code = await task(next);
  return { code, logs };
}

export async function runLaunch(
  ctx: AppContext,
  registry: AdapterRegistry,
  id: string,
  args: string[],
): Promise<number> {
  try {
    const adapter = registry.require(id);
    return await adapter.launch({ ...ctx, args, cwd: ctx.cwd });
  } catch (err) {
    reportCommandError(ctx, err);
    return 1;
  }
}

export async function runDoctor(ctx: AppContext, registry: AdapterRegistry): Promise<number> {
  const report = await collectDoctorReport(ctx, registry);
  ctx.log(formatDoctorReport(ctx, report));
  return report.runtime.every((item) => item.ok) ? 0 : 1;
}
