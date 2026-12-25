import { Box, Text } from "ink";
import { theme } from "./theme.js";
import { displayWidth, truncateMiddle } from "./format.js";

type Glyph = readonly [string, string, string, string, string];

const GLYPHS: Record<string, Glyph> = {
  a: [" ███ ", "█   █", "█████", "█   █", "█   █"],
  g: [" ███ ", "█    ", "█ ███", "█   █", " ███ "],
  e: ["█████", "█    ", "████ ", "█    ", "█████"],
  n: ["█   █", "██  █", "█ █ █", "█  ██", "█   █"],
  t: ["█████", "  █  ", "  █  ", "  █  ", "  █  "],
  d: ["████ ", "█   █", "█   █", "█   █", "████ "],
  o: [" ███ ", "█   █", "█   █", "█   █", " ███ "],
  c: [" ███ ", "█    ", "█    ", "█    ", " ███ "],
  k: ["█   █", "█  █ ", "███  ", "█  █ ", "█   █"],
};

export const LOGO_MIN_COLUMNS = 70;
export const COMPACT_MIN_ROWS = 18;

function spell(word: string): string[] {
  const glyphs = [...word].map((char) => {
    const glyph = GLYPHS[char];
    if (!glyph) {
      throw new Error(`Missing logo glyph for "${char}"`);
    }
    return glyph;
  });
  return [0, 1, 2, 3, 4].map((row) => glyphs.map((glyph) => glyph[row]).join(" "));
}

export function logoBanner(): { left: string; right: string }[] {
  const left = spell("agent");
  const right = spell("dock");
  return left.map((part, index) => ({ left: `${part}  `, right: right[index] ?? "" }));
}

interface LogoProps {
  columns: number;
  subtitle: string;
}

export function Logo({ columns, subtitle }: LogoProps) {
  const width = Math.max(20, columns - 4);
  const caption = truncateMiddle(subtitle, width);
  if (columns < LOGO_MIN_COLUMNS) {
    return (
      <Box flexDirection="column" alignItems="center" marginBottom={1}>
        <Text>
          <Text color={theme.logoMuted}>agent</Text>
          <Text bold color={theme.logoBright}>
            dock
          </Text>
        </Text>
        <Text dimColor>{caption}</Text>
      </Box>
    );
  }

  return (
    <Box flexDirection="column" alignItems="center" marginBottom={1}>
      {logoBanner().map((line) => (
        <Text key={`${line.left}${line.right}`}>
          <Text color={theme.logoMuted}>{line.left}</Text>
          <Text color={theme.logoBright}>{line.right}</Text>
        </Text>
      ))}
      <Box marginTop={1}>
        <Text dimColor>{caption}</Text>
      </Box>
    </Box>
  );
}

export function bannerWidth(): number {
  const line = logoBanner()[0];
  if (!line) {
    return 0;
  }
  return displayWidth(line.left) + displayWidth(line.right);
}
