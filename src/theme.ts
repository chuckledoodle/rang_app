import { Platform, useColorScheme } from "react-native";

// Palette follows the icon: warm oat, terracotta, near-black. One accent.
// Dark mode is the same palette shifted, not a generic black theme.

export type Palette = {
  background: string;
  text: string;
  muted: string;
  accent: string;
  onAccent: string;
  surface: string;
  border: string;
};

export const palettes: Record<"light" | "dark", Palette> = {
  light: {
    background: "#F3EBDD",
    text: "#1F1A16",
    muted: "#6E645A",
    accent: "#B5573B",
    onAccent: "#F3EBDD",
    surface: "#E9DFCC",
    border: "#D8CCB6",
  },
  dark: {
    background: "#1E1A16",
    text: "#F3EBDD",
    muted: "#A79B8D",
    accent: "#C9694B",
    onAccent: "#1E1A16",
    surface: "#2A2420",
    border: "#3B342D",
  },
};

export const fonts = {
  // New York on iOS. The loved one's name and the "Last call" line use it.
  serif: Platform.select({ ios: "ui-serif", default: "serif" }),
  // System font for everything else. undefined means the platform default.
  sans: undefined as string | undefined,
};

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 40,
  xxl: 64,
} as const;

export const radius = {
  control: 14,
  pill: 999,
} as const;

export function useTheme(): Palette {
  const scheme = useColorScheme();
  return scheme === "dark" ? palettes.dark : palettes.light;
}
