/**
 * iOS-style theme, used on iPhone and Android alike: the system grouped
 * backgrounds (grey page, white cards; black page, dark grey cards), iOS
 * system colours, and the iOS type scale. The accent is systemIndigo, the
 * iOS colour closest to Toolsmith's indigo.
 * Components use semantic names only — never raw hex values.
 */
import { createContext, useContext, type ReactNode } from "react";
import { Platform, useColorScheme } from "react-native";

const rgb = (r: number, g: number, b: number) => `rgb(${r}, ${g}, ${b})`;
const rgba = (r: number, g: number, b: number, a: number) => `rgba(${r}, ${g}, ${b}, ${a})`;

function palette(dark: boolean) {
  // iOS system colours (light / dark).
  const success = dark ? [48, 209, 88] : [52, 199, 89]; // systemGreen
  const warning = dark ? [255, 159, 10] : [255, 149, 0]; // systemOrange
  const danger = dark ? [255, 69, 58] : [255, 59, 48]; // systemRed
  const info = dark ? [10, 132, 255] : [0, 122, 255]; // systemBlue
  const accent = dark ? [111, 151, 255] : [40, 97, 244]; // Toolsmith blue
  const tint = (c: number[]) => rgba(c[0], c[1], c[2], dark ? 0.2 : 0.12);
  return {
    dark,
    /** Behind sheets and the status area. */
    canvas: dark ? rgb(17, 17, 19) : rgb(242, 242, 247),
    /** Page background: systemGroupedBackground (lifted off pure black in dark mode). */
    surface: dark ? rgb(17, 17, 19) : rgb(242, 242, 247),
    /** Cards and grouped rows: secondarySystemGroupedBackground. */
    surfaceRaised: dark ? rgb(30, 30, 33) : rgb(255, 255, 255),
    /** Fills, pressed rows, tracks: tertiary system fill. */
    surfaceHover: dark ? rgb(44, 44, 47) : rgb(229, 229, 234),
    surfaceActive: dark ? rgb(58, 58, 60) : rgb(209, 209, 214),
    /** Separators between rows. */
    line: dark ? rgb(56, 56, 58) : rgb(198, 198, 200),
    lineStrong: dark ? rgb(72, 72, 74) : rgb(174, 174, 178),
    /** Text fields sit on the card colour, without a border. */
    field: dark ? rgb(30, 30, 33) : rgb(255, 255, 255),
    fieldLine: dark ? rgb(58, 58, 60) : rgb(209, 209, 214),
    /** Gray (bordered) buttons: tertiarySystemFill. */
    button: dark ? rgba(118, 118, 128, 0.24) : rgba(118, 118, 128, 0.12),
    /** Floating bars over content (tab bar). */
    chrome: dark ? rgba(26, 26, 29, 0.94) : rgba(249, 249, 249, 0.94),
    /** Selected segment of a segmented control. */
    segment: dark ? rgb(99, 99, 102) : rgb(255, 255, 255),
    fg: dark ? rgb(255, 255, 255) : rgb(0, 0, 0),
    fgMuted: dark ? rgb(209, 209, 214) : rgb(60, 60, 67),
    fgSubtle: dark ? rgb(142, 142, 147) : rgb(138, 138, 142),
    fgFaint: dark ? rgb(99, 99, 102) : rgb(174, 174, 178),
    accent: rgb(accent[0], accent[1], accent[2]),
    accentTint: tint(accent),
    accentSoft: rgba(accent[0], accent[1], accent[2], dark ? 0.32 : 0.2),
    accentFg: rgb(255, 255, 255),
    success: rgb(success[0], success[1], success[2]),
    successTint: tint(success),
    warning: rgb(warning[0], warning[1], warning[2]),
    warningTint: tint(warning),
    danger: rgb(danger[0], danger[1], danger[2]),
    dangerTint: tint(danger),
    info: rgb(info[0], info[1], info[2]),
    infoTint: tint(info),
  };
}

export type Theme = ReturnType<typeof palette>;
/** iOS corner radii: small controls 8, grouped cards and fields 10, buttons 12, sheets 14. */
export const radius = { sm: 8, md: 10, lg: 12, xl: 14, pill: 999 } as const;
export const space = (n: number) => n * 4;
/**
 * iOS text styles: caption 12, footnote 13, subheadline 15, body 17,
 * title3 20, title2 22, large title 34.
 */
export const font = { xs: 12, sm: 13, sub: 15, md: 17, lg: 20, xl: 22, title: 34 } as const;

/**
 * Font families. iPhone uses the system font (San Francisco). Android gets
 * Inter, bundled in assets/fonts, which is the closest freely licensed match;
 * custom fonts on Android need one family per weight.
 */
const INTER: Record<string, string> = {
  "400": "Inter-Regular",
  "500": "Inter-Medium",
  "600": "Inter-SemiBold",
  "700": "Inter-Bold",
  "800": "Inter-Bold",
  "900": "Inter-Bold",
  normal: "Inter-Regular",
  bold: "Inter-Bold",
};
export function fontFamilyFor(weight?: string | number): string | undefined {
  if (Platform.OS !== "android") return undefined;
  return INTER[String(weight ?? "400")] ?? INTER["400"];
}
export const fonts = {
  /** Monospace: Menlo on iPhone ("monospace" does not exist there). */
  mono: Platform.select({ ios: "Menlo", default: "monospace" }) as string,
};

/** iOS keeps cards flat; only floating chrome (sheets, menus) gets a soft shadow. */
export function elevation(t: Theme, level: 1 | 2 = 1) {
  return {
    shadowColor: "#000",
    shadowOpacity: t.dark ? 0.5 : level === 2 ? 0.12 : 0.06,
    shadowRadius: level === 2 ? 20 : 8,
    shadowOffset: { width: 0, height: level === 2 ? 8 : 2 },
    elevation: level === 2 ? 10 : 3,
  };
}

const ThemeContext = createContext<Theme>(palette(false));

export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  return <ThemeContext.Provider value={palette(scheme === "dark")}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
