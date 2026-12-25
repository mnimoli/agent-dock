import { Box, Text } from "ink";
import type { ReactNode } from "react";
import type { DetectResult } from "../core/types.js";
import type { Messages } from "../i18n/index.js";
import {
  displayWidth,
  fillLine,
  homeize,
  layoutAgentRow,
  nameColumnWidth,
  padDisplay,
  parseHintSegments,
  statusColumnWidth,
  statusLabel,
  truncateMiddle,
} from "./format.js";
import { statusColor, theme } from "./theme.js";

interface AgentPickerProps {
  rows: DetectResult[];
  highlighted: string;
  width: number;
  messages: Messages;
  query: string;
  showNone?: boolean;
  noneSelected?: boolean;
}

export function CardBlank({ width }: { width: number }) {
  return <Text backgroundColor={theme.cardBg}>{fillLine(width)}</Text>;
}

export function CardShell({ width, children }: { width: number; children: ReactNode }) {
  return (
    <Box flexDirection="column" width={width} flexShrink={0}>
      <CardBlank width={width} />
      {children}
      <CardBlank width={width} />
    </Box>
  );
}

export function CardLine({
  width,
  text,
  accent = false,
  dim = false,
  color,
}: {
  width: number;
  text: string;
  accent?: boolean;
  dim?: boolean;
  color?: string;
}) {
  const prefix = accent ? "▎" : " ";
  const body = padDisplay(truncateMiddle(text, Math.max(0, width - 2)), Math.max(0, width - 2));
  return (
    <Box width={width} flexShrink={0}>
      <Text backgroundColor={theme.cardBg} color={accent ? theme.accent : undefined}>
        {prefix}
      </Text>
      <Text backgroundColor={theme.cardBg} dimColor={dim} color={color}>
        {` ${body}`}
      </Text>
    </Box>
  );
}

export function MethodList({
  methods,
  highlighted,
  width,
  hints,
  title,
}: {
  methods: Array<{ via: string; command: string }>;
  highlighted: number;
  width: number;
  hints: string;
  title?: string;
}) {
  return (
    <Box flexDirection="column" width={width} flexShrink={0}>
      {title ? <CardLine width={width} text={title} accent /> : null}
      {methods.map((method, index) => {
        const selected = index === highlighted;
        const label = padDisplay(method.via, 10);
        const commandWidth = Math.max(0, width - 14);
        const command = truncateMiddle(method.command, commandWidth);
        return (
          <Box key={method.via} width={width} flexShrink={0}>
            <Text backgroundColor={theme.cardBg} color={selected ? theme.accent : undefined}>
              {selected ? "▎" : " "}
            </Text>
            <Text backgroundColor={theme.cardBg} bold={selected} color={selected ? "white" : theme.muted}>
              {` ${label}  ${command}${fillLine(Math.max(0, commandWidth - displayWidth(command)))}`}
            </Text>
          </Box>
        );
      })}
      <CardBlank width={width} />
      <HintLine width={width} hints={hints} />
    </Box>
  );
}

export function PaletteList({
  items,
  highlighted,
  width,
  empty,
}: {
  items: Array<{ slash: string; title: string }>;
  highlighted: number;
  width: number;
  empty: string;
}) {
  return (
    <Box flexDirection="column" width={width} flexShrink={0}>
      {items.length === 0 ? <CardLine width={width} text={empty} dim /> : null}
      {items.map((item, index) => {
        const selected = index === highlighted;
        const label = padDisplay(item.slash, 10);
        const titleWidth = Math.max(0, width - 14);
        const command = truncateMiddle(item.title, titleWidth);
        const rest = fillLine(Math.max(0, titleWidth - displayWidth(command)));
        const bg = selected ? theme.tip : theme.cardBg;
        const fg = selected ? "black" : undefined;
        return (
          <Box key={item.slash} width={width} flexShrink={0}>
            <Text backgroundColor={bg} color={selected ? "black" : theme.muted}>
              {" "}
            </Text>
            <Text backgroundColor={bg} bold={selected} color={selected ? "black" : theme.muted}>
              {` ${label}  `}
            </Text>
            <Text backgroundColor={bg} color={fg} dimColor={!selected}>
              {`${command}${rest}`}
            </Text>
          </Box>
        );
      })}
    </Box>
  );
}

export function PromptInput({
  width,
  value,
  focused,
  placeholder,
}: {
  width: number;
  value: string;
  focused: boolean;
  placeholder: string;
}) {
  const shown = `${value || placeholder}${focused ? "▍" : ""}`;
  const body = padDisplay(truncateMiddle(shown, Math.max(0, width - 2)), Math.max(0, width - 2));
  return (
    <Box width={width} flexShrink={0}>
      <Text backgroundColor={theme.cardBg} color={focused ? theme.accent : theme.muted}>
        ▎
      </Text>
      <Text backgroundColor={theme.cardBg} color={focused ? "white" : undefined} dimColor={!focused}>
        {` ${body}`}
      </Text>
    </Box>
  );
}

export function KeyedText({
  text,
  dim = false,
  color,
  backgroundColor,
}: {
  text: string;
  dim?: boolean;
  color?: string;
  backgroundColor?: string;
}) {
  return (
    <>
      {parseHintSegments(text).map((segment, index) =>
        segment.key ? (
          <Text key={index} color="white" backgroundColor={backgroundColor}>
            {segment.text}
          </Text>
        ) : (
          <Text key={index} dimColor={dim} color={color} backgroundColor={backgroundColor}>
            {segment.text}
          </Text>
        ),
      )}
    </>
  );
}

export function HintLine({ width, hints }: { width: number; hints: string }) {
  const body = `${hints} `;
  const pad = Math.max(0, width - displayWidth(body));
  return (
    <Box width={width} flexShrink={0}>
      <Text backgroundColor={theme.cardBg}>{fillLine(pad)}</Text>
      <KeyedText text={body} dim backgroundColor={theme.cardBg} />
    </Box>
  );
}

export function CardHints({ width, hints }: { width: number; hints: string }) {
  return <HintLine width={width} hints={hints} />;
}

export function DoctorCard({
  width,
  lines,
  hints,
}: {
  width: number;
  lines: string[];
  hints: string;
}) {
  return (
    <Box flexDirection="column" width={width} flexShrink={0}>
      {lines.map((line, index) => (
        <CardLine key={`${index}-${line}`} width={width} text={line} accent={index === 0} dim={index > 0} />
      ))}
      <CardBlank width={width} />
      <HintLine width={width} hints={hints} />
    </Box>
  );
}

export function SelectedAgent({
  row,
  width,
  messages: t,
  homeDir,
  focused = false,
}: {
  row?: DetectResult;
  width: number;
  messages: Messages;
  homeDir: string;
  focused?: boolean;
}) {
  const bg = focused ? theme.tip : theme.cardBg;
  const fg = focused ? "black" : undefined;
  if (!row) {
    const label = truncateMiddle(t.tuiNoAgent, Math.max(0, width - 2));
    return (
      <>
        <Box width={width} flexShrink={0}>
          <Text backgroundColor={bg} color={focused ? "black" : theme.accent}>
            ▎
          </Text>
          <Text backgroundColor={bg} dimColor={!focused} color={fg}>
            {` ${padDisplay(label, Math.max(0, width - 2))}`}
          </Text>
        </Box>
        <CardBlank width={width} />
      </>
    );
  }
  const version = row.version ?? t.unknown;
  const path = row.binaryPath ? homeize(row.binaryPath, homeDir) : t.unknown;
  const name = truncateMiddle(row.name, Math.max(4, width - 3 - displayWidth(version)));
  const rest = Math.max(0, width - 2 - displayWidth(name) - displayWidth(version));
  const pathBody = padDisplay(truncateMiddle(path, Math.max(0, width - 2)), Math.max(0, width - 2));
  return (
    <>
      <Box width={width} flexShrink={0}>
        <Text backgroundColor={bg} color={focused ? "black" : theme.accent}>
          ▎
        </Text>
        <Text backgroundColor={bg} bold color={focused ? "black" : "white"}>
          {` ${name}`}
        </Text>
        <Text backgroundColor={bg}>{fillLine(rest)}</Text>
        <Text backgroundColor={bg} dimColor={!focused} color={fg}>
          {version}
        </Text>
      </Box>
      <Box width={width} flexShrink={0}>
        <Text backgroundColor={bg} color={focused ? "black" : undefined}>
          {" "}
        </Text>
        <Text backgroundColor={bg} dimColor={!focused} color={fg}>
          {` ${pathBody}`}
        </Text>
      </Box>
      <CardBlank width={width} />
    </>
  );
}

function PickerHeader({ width, title, esc }: { width: number; title: string; esc: string }) {
  const left = ` ${title}`;
  const right = `${esc} `;
  const gap = Math.max(1, width - displayWidth(left) - displayWidth(right));
  return (
    <Box width={width} flexShrink={0}>
      <Text backgroundColor={theme.cardBg} bold>
        {left}
      </Text>
      <Text backgroundColor={theme.cardBg}>{fillLine(gap)}</Text>
      <KeyedText text={right} dim backgroundColor={theme.cardBg} />
    </Box>
  );
}

export function AgentPicker({
  rows,
  highlighted,
  width,
  messages: t,
  query,
  showNone = false,
  noneSelected = false,
}: AgentPickerProps) {
  const labeled = rows.map((row) => row.name);
  const nameWidth = nameColumnWidth(labeled.length ? labeled : ["Agent"], width);
  const statusWidth = statusColumnWidth(rows.map((row) => statusLabel(row.status, t)));
  const noneLabel = truncateMiddle(t.tuiNoAgent, Math.max(0, width - 3));
  const noneRest = fillLine(Math.max(0, width - 2 - displayWidth(noneLabel)));

  return (
    <Box flexDirection="column" width={width} flexShrink={0}>
      <PickerHeader width={width} title={t.tuiSelectAgent} esc="esc" />
      <PromptInput width={width} value={query} focused placeholder={t.tuiSelectAgentSearch} />
      <CardBlank width={width} />
      {showNone ? (
        <Box width={width} flexShrink={0}>
          <Text backgroundColor={noneSelected ? theme.tip : theme.cardBg} color={noneSelected ? "black" : theme.muted}>
            {noneSelected ? "●" : " "}
          </Text>
          <Text
            backgroundColor={noneSelected ? theme.tip : theme.cardBg}
            bold={noneSelected}
            color={noneSelected ? "black" : theme.muted}
          >
            {` ${noneLabel}${noneRest}`}
          </Text>
        </Box>
      ) : null}
      {rows.length === 0 && !showNone ? <CardLine width={width} text={t.tuiSelectAgentEmpty} dim /> : null}
      {rows.map((row) => {
        const selected = !noneSelected && row.id === highlighted;
        const layout = layoutAgentRow({
          name: row.name,
          statusLabel: statusLabel(row.status, t),
          version: row.version ?? t.unknown,
          width,
          nameWidth,
          statusWidth,
        });
        const bg = selected ? theme.tip : theme.cardBg;
        return (
          <Box key={row.id} width={width} flexShrink={0}>
            <Text backgroundColor={bg} color={selected ? "black" : theme.muted}>
              {selected ? "●" : " "}
            </Text>
            <Text backgroundColor={bg} bold={selected} color={selected ? "black" : theme.muted}>
              {` ${layout.name}  `}
            </Text>
            <Text backgroundColor={bg} color={selected ? "black" : statusColor(row.status)}>
              {`${layout.status} `}
            </Text>
            <Text backgroundColor={bg} color={selected ? "black" : undefined} dimColor={!selected}>
              {layout.version}
            </Text>
          </Box>
        );
      })}
    </Box>
  );
}
