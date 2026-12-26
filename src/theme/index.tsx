/**
 * Colours mirror toolsmith-console/src/lib/styles/tokens.css (see DESIGN.md).
 * Components use semantic names only — never raw hex values.
 */
import { createContext, useContext, type ReactNode } from "react";
import { useColorScheme } from "react-native";

const rgb = (r: number, g: number, b: number) => `rgb(${r}, ${g}, ${b})`;
const rgba = (r: number, g: number, b: number, a: number) => `rgba(${r}, ${g}, ${b}, ${a})`;

function palette(dark: boolean) {
  const success = dark ? [92, 186, 136] : [45, 157, 107];
  const warning = dark ? [232, 190, 84] : [197, 139, 12];
  const danger = dark ? [236, 104, 98] : [217, 63, 63];
  const info = dark ? [96, 165, 240] : [47, 127, 209];
  const accent = dark ? [124, 134, 232] : [94, 106, 210];
  const tint = (c: number[]) => rgba(c[0], c[1], c[2], dark ? 0.16 : 0.1);
  return {
    dark,
    canvas: dark ? rgb(31, 31, 31) : rgb(250, 250, 250),
    surface: dark ? rgb(24, 24, 24) : rgb(255, 255, 255),
    surfaceRaised: dark ? rgb(30, 30, 30) : rgb(255, 255, 255),
    surfaceHover: dark ? rgb(44, 44, 44) : rgb(245, 245, 245),
    surfaceActive: dark ? rgb(56, 56, 56) : rgb(234, 234, 234),
    line: dark ? rgb(42, 42, 42) : rgb(229, 229, 229),
    lineStrong: dark ? rgb(62, 62, 62) : rgb(212, 212, 212),
    field: dark ? rgb(43, 43, 43) : rgb(255, 255, 255),
    fieldLine: dark ? rgb(43, 43, 43) : rgb(229, 229, 229),
    button: dark ? rgb(54, 54, 54) : rgb(255, 255, 255),
    fg: dark ? rgb(240, 240, 240) : rgb(10, 10, 10),
    fgMuted: dark ? rgb(204, 204, 204) : rgb(64, 64, 64),
    fgSubtle: dark ? rgb(156, 156, 156) : rgb(115, 115, 115),
    fgFaint: dark ? rgb(117, 117, 117) : rgb(163, 163, 163),
    accent: rgb(accent[0], accent[1], accent[2]),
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
export const radius = { sm: 6, md: 8, lg: 12 } as const;
export const space = (n: number) => n * 4;
export const font = { xs: 12, sm: 13, md: 15, lg: 17, xl: 22 } as const;

const ThemeContext = createContext<Theme>(palette(false));

export function ThemeProvider({ children }: { children: ReactNode }) {
  const scheme = useColorScheme();
  return <ThemeContext.Provider value={palette(scheme === "dark")}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
