import os from "node:os";
import path from "node:path";
import { collectSearchPaths, dirExists, isWritableDir } from "../platform/paths.js";
import type { AppContext } from "./context.js";
import { detectAdapter } from "./detector.js";
import type { AdapterRegistry } from "./registry.js";

export interface DoctorReport {
  runtime: Array<{ label: string; value: string; ok: boolean }>;
  searchDirs: string[];
  agents: Array<{ id: string; name: string; status: string; path?: string; version?: string }>;
  permissions: Array<{ path: string; ok: boolean }>;
}

export async function collectDoctorReport(
  ctx: AppContext,
  registry: AdapterRegistry,
): Promise<DoctorReport> {
  const nodeOk = Number(process.versions.node.split(".")[0] ?? 0) >= 20;
  const npmPath = ctx.which("npm");
  const curlPath = ctx.which("curl");
  const searchDirs = collectSearchPaths(ctx);

  const agents = await Promise.all(
    registry.all().map(async (adapter) => {
      const detected = await detectAdapter(adapter, ctx);
      return {
        id: adapter.id,
        name: adapter.name,
        status: detected.status,
        path: detected.binaryPath,
        version: detected.version,
      };
    }),
  );

  const permissionTargets = [
    path.join(ctx.homeDir, ".local", "bin"),
    path.join(ctx.homeDir, "bin"),
    path.join(ctx.homeDir, ".opencode", "bin"),
  ];

  return {
    runtime: [
      { label: "Node", value: process.version, ok: nodeOk },
      { label: "npm", value: npmPath ?? ctx.messages.doctorMissing, ok: Boolean(npmPath) },
      { label: "curl", value: curlPath ?? ctx.messages.doctorMissing, ok: Boolean(curlPath) },
      {
        label: "OS",
        value: `${os.platform()} ${os.arch()}${ctx.isWsl ? " (WSL)" : ""}`,
        ok: true,
      },
    ],
    searchDirs,
    agents,
    permissions: permissionTargets.map((dir) => ({
      path: dir,
      ok: dirExists(dir) && isWritableDir(dir),
    })),
  };
}

export function formatDoctorReport(ctx: AppContext, report: DoctorReport): string {
  const t = ctx.messages;
  const lines: string[] = [t.doctorTitle, "", t.doctorRuntime];
  for (const item of report.runtime) {
    lines.push(`  ${item.label.padEnd(8)} ${item.value}  ${item.ok ? t.doctorOk : t.doctorMissing}`);
  }
  lines.push("", t.doctorSearch);
  for (const dir of report.searchDirs) {
    lines.push(`  ${dir}${dirExists(dir) ? "" : `  (${t.doctorMissing})`}`);
  }
  lines.push("", t.doctorAgents);
  for (const agent of report.agents) {
    const version = agent.version ?? t.unknown;
    const agentPath = agent.path ?? t.unknown;
    lines.push(`  ${agent.id.padEnd(10)} ${agent.status.padEnd(10)} ${version.padEnd(12)} ${agentPath}`);
  }
  lines.push("", t.doctorPermissions);
  for (const item of report.permissions) {
    lines.push(`  ${item.path}  ${item.ok ? t.doctorWritable : t.doctorNotWritable}`);
  }
  return lines.join("\n");
}
