import { useEffect, useState } from "react";
import { Box, Text, useInput, useStdout } from "ink";
import type { DoctorReport } from "../core/doctor.js";
import type { DetectResult, InstallVia } from "../core/types.js";
import { format, type Messages } from "../i18n/index.js";
import { AgentPicker, CardBlank, CardHints, CardLine, CardShell, DoctorCard, HintLine, KeyedText, MethodList, PaletteList, PromptInput, SelectedAgent } from "./AgentList.js";
import {
  cardWidth,
  cycleIndex,
  displayWidth,
  dockResultNotice,
  formatDoctorSummary,
  homeize,
  isSelectableAgent,
  truncateMiddle,
} from "./format.js";
import { isTerminalResponse } from "./input.js";
import { COMPACT_MIN_ROWS, Logo } from "./logo.js";
import {
  commandExtras,
  filterPaletteCommands,
  isSlashMenu,
  paletteCommands,
  type PaletteCommand,
} from "./palette.js";
import { theme } from "./theme.js";

export type TuiLeave =
  | { type: "quit" }
  | { type: "launch"; id: string; args: string[] };

export type DockCommand = "install" | "update" | "uninstall";

export interface CommandPreview {
  via: string;
  command: string;
}

export interface InstallChoice {
  via: InstallVia;
  label: string;
  command: string;
}

interface AppProps {
  subtitle: string;
  messages: Messages;
  rows: DetectResult[];
  initialAgent?: string;
  cwd: string;
  homeDir: string;
  version: string;
  onDetect: () => Promise<DetectResult[]>;
  onInstall: (id: string, via: InstallVia) => Promise<string[]>;
  onUpdate: (id: string) => Promise<string[]>;
  onUninstall: (id: string) => Promise<string[]>;
  onListMethods: (id: string) => InstallChoice[];
  onPreview: (row: DetectResult, kind: DockCommand, via?: InstallVia) => CommandPreview | null;
  onDoctor: () => Promise<DoctorReport>;
  onLeave: (action: TuiLeave) => void;
}

type Mode =
  | "list"
  | "pick-agent"
  | "pick-install"
  | "confirm-install"
  | "confirm-update"
  | "confirm-uninstall"
  | "confirm-quit"
  | "working"
  | "doctor";

function filterAgents(rows: DetectResult[], query: string): DetectResult[] {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return rows;
  }
  return rows.filter(
    (row) => row.id.toLowerCase().includes(needle) || row.name.toLowerCase().includes(needle),
  );
}

function noneOptionVisible(query: string, label: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) {
    return true;
  }
  return label.toLowerCase().includes(needle);
}

type HomeFocus = "prompt" | "agent";

export function App({
  subtitle,
  messages: t,
  rows: initialRows,
  initialAgent,
  cwd,
  homeDir,
  version,
  onDetect,
  onInstall,
  onUpdate,
  onUninstall,
  onListMethods,
  onPreview,
  onDoctor,
  onLeave,
}: AppProps) {
  const { stdout } = useStdout();
  const [size, setSize] = useState({
    columns: stdout.columns ?? 80,
    rows: stdout.rows ?? 24,
  });
  const [rows, setRows] = useState(initialRows);
  const initialRow = initialRows.find((row) => row.id === initialAgent);
  const [highlighted, setHighlighted] = useState(
    initialRow && isSelectableAgent(initialRow) ? initialRow.id : "",
  );
  const [mode, setMode] = useState<Mode>("list");
  const [notice, setNotice] = useState("");
  const [preview, setPreview] = useState<CommandPreview | null>(null);
  const [methods, setMethods] = useState<InstallChoice[]>([]);
  const [methodIndex, setMethodIndex] = useState(0);
  const [pickIndex, setPickIndex] = useState(0);
  const [pickQuery, setPickQuery] = useState("");
  const [prompt, setPrompt] = useState("");
  const [paletteIndex, setPaletteIndex] = useState(0);
  const [doctorLines, setDoctorLines] = useState<string[]>([]);
  const [dockId, setDockId] = useState("");
  const [focus, setFocus] = useState<HomeFocus>("prompt");

  const current = rows.find((row) => row.id === highlighted);
  const hasAgent = Boolean(current && isSelectableAgent(current));
  const dockRow = rows.find((row) => row.id === dockId);
  const target = dockRow ?? current;
  const compact = size.rows < COMPACT_MIN_ROWS;
  const width = cardWidth(size.columns);
  const commands = paletteCommands(t, current?.name ?? "");
  const slashMenu = isSlashMenu(prompt);
  const filtered = filterPaletteCommands(commands, prompt, { hasAgent });
  const activePaletteIndex = filtered.length === 0 ? 0 : Math.min(paletteIndex, filtered.length - 1);
  const pickRows = filterAgents(rows, pickQuery);
  const showNone = noneOptionVisible(pickQuery, t.tuiNoAgent);
  const pickCount = pickRows.length + (showNone ? 1 : 0);
  const activePickIndex = pickCount === 0 ? 0 : Math.min(pickIndex, pickCount - 1);
  const noneSelected = showNone && activePickIndex === 0;
  const pickAgentIndex = showNone ? activePickIndex - 1 : activePickIndex;
  const pickId = noneSelected ? "" : (pickRows[pickAgentIndex]?.id ?? highlighted);

  useEffect(() => {
    const onResize = () => {
      setSize({
        columns: stdout.columns ?? 80,
        rows: stdout.rows ?? 24,
      });
    };
    stdout.on("resize", onResize);
    return () => {
      stdout.off("resize", onResize);
    };
  }, [stdout]);

  const runDockCommand = async (kind: DockCommand) => {
    const id = (kind === "install" ? dockId : highlighted) || highlighted;
    if (!id) {
      return;
    }
    setMode("working");
    setNotice("");
    const logs =
      kind === "install"
        ? await onInstall(id, (preview?.via as InstallVia) ?? "npm")
        : kind === "update"
          ? await onUpdate(id)
          : await onUninstall(id);
    const nextRows = await onDetect();
    setRows(nextRows);
    setNotice(dockResultNotice(logs, [t.installOk, t.updateOk, t.uninstallOk], preview?.command));
    setPreview(null);
    setMethods([]);
    if (kind === "install") {
      const installed = nextRows.find((row) => row.id === id);
      if (installed && isSelectableAgent(installed)) {
        setHighlighted(id);
      }
    }
    if (kind === "uninstall" && highlighted === id) {
      setHighlighted("");
    }
    setDockId("");
    closePrompt();
    setMode("list");
  };

  const beginConfirm = (kind: DockCommand, via?: InstallVia) => {
    if (!highlighted || !current) {
      return;
    }
    if ((kind === "update" || kind === "uninstall") && current.status === "missing") {
      setNotice(t.notInstalled);
      setMode("list");
      return;
    }
    setNotice("");
    setPreview(onPreview(current, kind, via));
    setMode(`confirm-${kind}`);
  };

  const beginInstall = (row: DetectResult) => {
    const choices = onListMethods(row.id);
    if (choices.length === 0) {
      setNotice(t.noInstallMethod);
      setDockId("");
      setMode("list");
      return;
    }
    setNotice("");
    setDockId(row.id);
    setPickQuery("");
    setMethods(choices);
    setMethodIndex(0);
    if (choices.length === 1) {
      const choice = choices[0]!;
      setPreview({ via: choice.via, command: choice.command });
      setMode("confirm-install");
      return;
    }
    setMode("pick-install");
  };

  const handleLaunch = (args: string[] = []) => {
    if (!highlighted) {
      return;
    }
    const row = rows.find((item) => item.id === highlighted);
    if (!row || row.status === "missing" || row.status === "error") {
      setNotice(t.tuiCannotLaunch);
      setMode("list");
      return;
    }
    onLeave({ type: "launch", id: highlighted, args });
  };

  const beginDoctor = async () => {
    setNotice("");
    setMode("working");
    try {
      const report = await onDoctor();
      setDoctorLines(formatDoctorSummary(report, t, Math.max(0, width - 2)));
      setMode("doctor");
    } catch (err) {
      setNotice(err instanceof Error ? err.message : String(err));
      setMode("list");
    }
  };

  const closePrompt = () => {
    setPrompt("");
    setPaletteIndex(0);
  };

  const beginPickAgent = (seed = "") => {
    closePrompt();
    setNotice("");
    setPickQuery(seed);
    const agents = filterAgents(rows, seed);
    const show = noneOptionVisible(seed, t.tuiNoAgent);
    if (!highlighted) {
      setPickIndex(0);
    } else {
      const idx = agents.findIndex((row) => row.id === highlighted);
      setPickIndex(idx >= 0 ? idx + (show ? 1 : 0) : 0);
    }
    setMode("pick-agent");
  };

  const clearAgent = () => {
    setHighlighted("");
    setPickQuery("");
    setNotice("");
    setFocus("prompt");
    setMode("list");
  };

  const applyAgent = (row: DetectResult | undefined) => {
    if (!row) {
      return;
    }
    if (!isSelectableAgent(row)) {
      beginInstall(row);
      return;
    }
    setHighlighted(row.id);
    setPickQuery("");
    setNotice("");
    setFocus("prompt");
    setMode("list");
  };

  const runPalette = (command: PaletteCommand) => {
    if (command.requiresAgent && !hasAgent) {
      return;
    }
    const extra = commandExtras(command.id, prompt);
    closePrompt();
    setFocus("prompt");
    switch (command.id) {
      case "agent":
        beginPickAgent();
        return;
      case "launch":
        handleLaunch(extra);
        return;
      case "install":
        if (current) {
          beginInstall(current);
        }
        return;
      case "update":
        beginConfirm("update");
        return;
      case "uninstall":
        beginConfirm("uninstall");
        return;
      case "doctor":
        void beginDoctor();
        return;
    }
  };

  const submitPrompt = () => {
    if (!slashMenu) {
      return;
    }
    const command = filtered[activePaletteIndex];
    if (command) {
      runPalette(command);
    }
  };

  useInput((input, key) => {
    if (mode === "working") {
      return;
    }
    if (isTerminalResponse(input)) {
      return;
    }
    if (mode === "list") {
      if (key.tab || input === "\t") {
        setFocus((currentFocus) => (currentFocus === "prompt" ? "agent" : "prompt"));
        return;
      }
      if (focus === "agent") {
        if (key.return) {
          beginPickAgent();
          return;
        }
        if (key.escape) {
          closePrompt();
          setMode("confirm-quit");
          return;
        }
        return;
      }
      if (slashMenu && key.upArrow) {
        setPaletteIndex(cycleIndex(activePaletteIndex, -1, filtered.length));
        return;
      }
      if (slashMenu && key.downArrow) {
        setPaletteIndex(cycleIndex(activePaletteIndex, 1, filtered.length));
        return;
      }
      if (key.return) {
        submitPrompt();
        return;
      }
      if (key.escape) {
        if (slashMenu || prompt) {
          closePrompt();
          return;
        }
        setMode("confirm-quit");
        return;
      }
      if (key.backspace || key.delete) {
        setPrompt((value) => value.slice(0, -1));
        setPaletteIndex(0);
        return;
      }
      if (input && input !== "\t" && !key.ctrl && !key.meta) {
        setPrompt((value) => `${value}${input}`);
        setPaletteIndex(0);
      }
      return;
    }
    if (mode === "pick-agent") {
      if (key.tab || input === "\t") {
        return;
      }
      if (key.upArrow) {
        setPickIndex(cycleIndex(activePickIndex, -1, pickCount));
        return;
      }
      if (key.downArrow) {
        setPickIndex(cycleIndex(activePickIndex, 1, pickCount));
        return;
      }
      if (key.return) {
        if (noneSelected) {
          clearAgent();
          return;
        }
        applyAgent(pickRows[pickAgentIndex]);
        return;
      }
      if (key.escape) {
        setPickQuery("");
        setFocus("agent");
        setMode("list");
        return;
      }
      if (key.backspace || key.delete) {
        setPickQuery((value) => value.slice(0, -1));
        setPickIndex(0);
        return;
      }
      if (input && input !== "\t" && !key.ctrl && !key.meta) {
        setPickQuery((value) => `${value}${input}`);
        setPickIndex(0);
      }
      return;
    }
    if (mode === "doctor") {
      if (key.escape || input === "q") {
        setMode("list");
      }
      return;
    }
    if (mode === "pick-install") {
      if (key.upArrow || input === "k") {
        setMethodIndex((index) => cycleIndex(index, -1, methods.length));
        return;
      }
      if (key.downArrow || input === "j") {
        setMethodIndex((index) => cycleIndex(index, 1, methods.length));
        return;
      }
      if (key.return) {
        const choice = methods[methodIndex];
        if (choice) {
          setPreview({ via: choice.via, command: choice.command });
          setMode("confirm-install");
        }
        return;
      }
      if (input === "q" || key.escape) {
        setDockId("");
        setMode("list");
      }
      return;
    }
    if (mode === "confirm-quit") {
      if (input === "y" || input === "Y" || key.return) {
        onLeave({ type: "quit" });
      } else if (input === "n" || input === "N" || key.escape) {
        setMode("list");
      }
      return;
    }
    if (mode.startsWith("confirm")) {
      if (input === "y" || input === "Y") {
        const kind: DockCommand =
          mode === "confirm-install" ? "install" : mode === "confirm-update" ? "update" : "uninstall";
        void runDockCommand(kind);
      } else if (input === "n" || input === "N" || key.escape) {
        if (mode === "confirm-install" && methods.length > 1) {
          setMode("pick-install");
        } else {
          setPreview(null);
          setDockId("");
          setMode("list");
        }
      }
    }
  });

  const confirmHints = `y ${t.tuiConfirmYes}   n ${t.tuiConfirmNo}`;
  const question =
    mode === "confirm-quit"
      ? t.confirmQuit
      : mode === "confirm-uninstall"
        ? t.confirmUninstall
        : preview?.via === "npm" && mode === "confirm-install"
          ? t.confirmNpm
          : mode === "confirm-update"
            ? t.confirmUpdate
            : t.confirmInstall;

  const tipText = (() => {
    if (mode === "working") {
      return "";
    }
    if (mode === "pick-agent") {
      return t.tuiTipPickInstall;
    }
    if (focus === "agent") {
      return t.tuiTipAgentBar;
    }
    if (slashMenu) {
      return t.tuiTipPalette;
    }
    if (mode === "doctor") {
      return t.tuiTipDoctor;
    }
    if (mode === "pick-install") {
      return t.tuiTipPickInstall;
    }
    if (mode.startsWith("confirm")) {
      return t.tuiTipConfirm;
    }
    if (notice) {
      return notice.split("\n").find(Boolean) ?? notice;
    }
    return t.tuiTipLaunch;
  })();

  const cwdLabel = truncateMiddle(homeize(cwd, homeDir), Math.max(8, size.columns - displayWidth(version) - 6));
  const confirmVisible =
    mode === "confirm-install" ||
    mode === "confirm-update" ||
    mode === "confirm-uninstall" ||
    mode === "confirm-quit";
  const listVisible = mode === "list";
  const promptHints =
    focus === "agent"
      ? `${t.tuiAgentBarHint}   ${t.tuiHintEsc}`
      : slashMenu
        ? t.tuiPaletteHint
        : `${t.tuiHintTab}   ${t.tuiHintEsc}`;
  const showPalette = slashMenu && focus === "prompt";

  return (
    <Box flexDirection="column" width={size.columns} height={size.rows}>
      {compact ? null : <Box flexGrow={1} />}
      <Box flexDirection="column" alignItems="center" paddingX={1}>
        <Logo columns={size.columns} subtitle={subtitle} />
        <CardShell width={width}>
          {listVisible ? (
            <>
              <SelectedAgent
                row={hasAgent ? current : undefined}
                width={width}
                messages={t}
                homeDir={homeDir}
                focused={focus === "agent"}
              />
              {showPalette ? (
                <PaletteList
                  items={filtered.map((item) => ({ slash: item.slash, title: item.title }))}
                  highlighted={activePaletteIndex}
                  width={width}
                  empty={t.tuiPaletteEmpty}
                />
              ) : null}
              {showPalette ? <CardBlank width={width} /> : null}
              <PromptInput
                width={width}
                value={prompt}
                focused={focus === "prompt"}
                placeholder={t.tuiPromptPlaceholder}
              />
              <CardHints width={width} hints={promptHints} />
            </>
          ) : null}
          {mode === "pick-agent" ? (
            <AgentPicker
              rows={pickRows}
              highlighted={pickId}
              width={width}
              messages={t}
              query={pickQuery}
              showNone={showNone}
              noneSelected={noneSelected}
            />
          ) : null}
          {mode === "pick-install" ? (
            <MethodList
              methods={methods.map((method) => ({ via: method.label, command: method.command }))}
              highlighted={methodIndex}
              width={width}
              hints={t.tuiTipPickInstall}
              title={format(t.chooseInstall, { name: target?.name ?? dockId })}
            />
          ) : null}
          {confirmVisible ? (
            <ConfirmCard
              width={width}
              title={mode === "confirm-quit" ? question : `${question} ${target?.name ?? highlighted}`}
              command={
                mode === "confirm-quit"
                  ? undefined
                  : (preview?.command ?? (mode === "confirm-uninstall" ? t.noUninstallMethod : t.noInstallMethod))
              }
              hints={confirmHints}
            />
          ) : null}
          {mode === "working" ? (
            <WorkingCard width={width} title={t.tuiWorking} detail={target?.name ?? highlighted} />
          ) : null}
          {mode === "doctor" ? (
            <DoctorCard width={width} lines={doctorLines} hints={t.tuiTipDoctor} />
          ) : null}
        </CardShell>
        {tipText ? (
          <Tip width={width} label={t.tuiTipLabel} text={tipText} notice={Boolean(notice) && mode === "list" && !slashMenu} />
        ) : null}
      </Box>
      <Box flexGrow={1} />
      <StatusBar cwd={cwdLabel} version={version} columns={size.columns} />
    </Box>
  );
}

function ConfirmCard({
  width,
  title,
  command,
  hints,
}: {
  width: number;
  title: string;
  command?: string;
  hints: string;
}) {
  return (
    <Box flexDirection="column" width={width} flexShrink={0}>
      <CardLine width={width} text={title} accent />
      {command ? <CardLine width={width} text={command} dim /> : null}
      <CardBlank width={width} />
      <HintLine width={width} hints={hints} />
    </Box>
  );
}

function WorkingCard({ width, title, detail }: { width: number; title: string; detail: string }) {
  return (
    <Box flexDirection="column" width={width} flexShrink={0}>
      <CardLine width={width} text={title} accent color={theme.working} />
      <CardLine width={width} text={detail} dim />
    </Box>
  );
}

function Tip({
  width,
  label,
  text,
  notice,
}: {
  width: number;
  label: string;
  text: string;
  notice: boolean;
}) {
  const prefix = displayWidth(`● ${label} `);
  const body = truncateMiddle(text, Math.max(8, width - prefix));
  return (
    <Box marginTop={1} width={width}>
      <Text color={theme.tip}>● </Text>
      <Text dimColor>{label} </Text>
      {notice ? <Text color={theme.notice}>{body}</Text> : <KeyedText text={body} />}
    </Box>
  );
}

function StatusBar({
  cwd,
  version,
  columns,
}: {
  cwd: string;
  version: string;
  columns: number;
}) {
  return (
    <Box paddingX={1} justifyContent="space-between" width={columns}>
      <Text dimColor>{cwd}</Text>
      <Text dimColor>{version}</Text>
    </Box>
  );
}
