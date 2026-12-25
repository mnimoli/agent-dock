#!/usr/bin/env node
import { Command } from "commander";
import { createDefaultRegistry } from "./adapters/index.js";
import { parseInstallVia, splitLaunchArgs } from "./core/args.js";
import { runDoctor, runInstall, runLaunch, runList, runUninstall, runUpdate } from "./core/commands.js";
import { createAppContext } from "./core/context.js";
import { startTui } from "./tui/start.js";
import { VERSION } from "./version.js";

async function main(): Promise<void> {
  const ctx = createAppContext();
  const registry = createDefaultRegistry();
  const program = new Command();
  program.enablePositionalOptions();

  program
    .name("agentdock")
    .description(ctx.messages.cliDescription)
    .version(VERSION)
    .action(async () => {
      process.exitCode = await startTui(ctx);
    });

  program
    .command("list")
    .description("List detected coding agents")
    .action(async () => {
      process.exitCode = await runList(ctx, registry);
    });

  program
    .command("install")
    .argument("<id>", "codex | claude | opencode")
    .option("--via <method>", "npm | official")
    .description("Install an agent (choose npm or the official installer)")
    .action(async (id: string, opts: { via?: string }) => {
      process.exitCode = await runInstall(ctx, registry, id, parseInstallVia(opts.via));
    });

  program
    .command("update")
    .argument("[id]", "agent id; omit to update all installed agents")
    .description("Update one agent or every installed agent")
    .action(async (id?: string) => {
      process.exitCode = await runUpdate(ctx, registry, id);
    });

  program
    .command("uninstall")
    .argument("<id>", "codex | claude | opencode")
    .description("Uninstall an agent (prints the command and asks to confirm)")
    .action(async (id: string) => {
      process.exitCode = await runUninstall(ctx, registry, id);
    });

  program
    .command("launch")
    .argument("<id>", "codex | claude | opencode")
    .argument("[args...]", "arguments forwarded after --")
    .allowUnknownOption()
    .passThroughOptions()
    .description("Launch an installed agent")
    .action(async (id: string, args: string[]) => {
      process.exitCode = await runLaunch(ctx, registry, id, splitLaunchArgs(args));
    });

  program
    .command("doctor")
    .description("Diagnose Node, PATH, and agent readiness")
    .action(async () => {
      process.exitCode = await runDoctor(ctx, registry);
    });

  await program.parseAsync(process.argv);
}

main().catch((err: unknown) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`${message}\n`);
  process.exitCode = 1;
});
