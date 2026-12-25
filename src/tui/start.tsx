import { render } from "ink";
import { createDefaultRegistry } from "../adapters/index.js";
import { rememberedVia } from "../core/config.js";
import { detectAllAgents, runInstall, runLaunch, runList, runUninstall, runUpdate, runWithLogs } from "../core/commands.js";
import type { AppContext } from "../core/context.js";
import { collectDoctorReport } from "../core/doctor.js";
import { listInstallMethods, previewInstall, previewUninstall, previewUpdate } from "../core/installer.js";
import { discardPendingStdin } from "../platform/tty.js";
import { VERSION } from "../version.js";
import { App, type TuiLeave } from "./App.js";

function clearScreen(): void {
  process.stdout.write("\x1b[2J\x1b[3J\x1b[H\x1b[?25h");
}

export async function startTui(ctx: AppContext): Promise<number> {
  const registry = createDefaultRegistry();
  if (!process.stdout.isTTY || !process.stdin.isTTY) {
    return runList(ctx, registry);
  }

  const detectAll = () => detectAllAgents(ctx, registry);
  let sessionAgent: string | undefined;

  while (true) {
    clearScreen();
    const rows = await detectAll();
    await discardPendingStdin();
    const leave = await new Promise<TuiLeave>((resolve) => {
      const instance = render(
        <App
          subtitle={ctx.messages.subtitle}
          messages={ctx.messages}
          rows={rows}
          initialAgent={sessionAgent}
          cwd={ctx.cwd}
          homeDir={ctx.homeDir}
          version={VERSION}
          onDetect={detectAll}
          onInstall={async (id, via) => {
            const { logs } = await runWithLogs(ctx, (next) => runInstall(next, registry, id, via));
            return logs;
          }}
          onUpdate={async (id) => {
            const { logs } = await runWithLogs(ctx, (next) => runUpdate(next, registry, id));
            return logs;
          }}
          onUninstall={async (id) => {
            const { logs } = await runWithLogs(ctx, (next) => runUninstall(next, registry, id));
            return logs;
          }}
          onListMethods={(id) => {
            const adapter = registry.get(id);
            if (!adapter) {
              return [];
            }
            return listInstallMethods(adapter, ctx).map((method) => ({
              via: method.via,
              label: method.via === "npm" ? ctx.messages.viaNpm : ctx.messages.viaOfficial,
              command: method.command.display,
            }));
          }}
          onPreview={(row, kind, via) => {
            const adapter = registry.get(row.id);
            if (!adapter) {
              return null;
            }
            const remembered = via ?? rememberedVia(ctx.config, row.id) ?? row.installVia;
            const preview =
              kind === "install"
                ? via
                  ? listInstallMethods(adapter, ctx).find((method) => method.via === via) ?? previewInstall(adapter, ctx)
                  : previewInstall(adapter, ctx)
                : kind === "update"
                  ? previewUpdate(adapter, ctx, row.channel, remembered)
                  : previewUninstall(adapter, ctx, row, remembered);
            if (!preview) {
              return null;
            }
            return { via: preview.via, command: preview.command.display };
          }}
          onDoctor={() => collectDoctorReport(ctx, registry)}
          onLeave={(action) => {
            if (action.type === "launch") {
              sessionAgent = action.id;
            }
            instance.unmount();
            resolve(action);
          }}
        />,
      );
    });

    if (leave.type === "quit") {
      clearScreen();
      return 0;
    }

    await runLaunch(ctx, registry, leave.id, leave.args);
  }
}
