/** File-type icon and colour by name, in the spirit of VS Code's Seti icons. */
import { Braces, File, FileArchive, FileAudio, FileCode, FileCog, FileImage, FileJson, FileLock, FileSpreadsheet, FileTerminal, FileText, FileType, FileVideo, type LucideIcon } from "lucide-react-native";

export interface FileKind { Icon: LucideIcon; color: string; label: string }

const byExt: Record<string, FileKind> = {
  ts: { Icon: FileCode, color: "#3178C6", label: "TypeScript" },
  tsx: { Icon: FileCode, color: "#3178C6", label: "TypeScript React" },
  mts: { Icon: FileCode, color: "#3178C6", label: "TypeScript" },
  js: { Icon: FileCode, color: "#E8C547", label: "JavaScript" },
  jsx: { Icon: FileCode, color: "#E8C547", label: "JavaScript React" },
  mjs: { Icon: FileCode, color: "#E8C547", label: "JavaScript" },
  cjs: { Icon: FileCode, color: "#E8C547", label: "JavaScript" },
  json: { Icon: FileJson, color: "#CBCB41", label: "JSON" },
  jsonc: { Icon: FileJson, color: "#CBCB41", label: "JSON" },
  md: { Icon: FileText, color: "#519ABA", label: "Markdown" },
  mdx: { Icon: FileText, color: "#519ABA", label: "MDX" },
  txt: { Icon: FileText, color: "#8E8E93", label: "Plain Text" },
  css: { Icon: Braces, color: "#42A5F5", label: "CSS" },
  scss: { Icon: Braces, color: "#F55385", label: "SCSS" },
  html: { Icon: FileCode, color: "#E34C26", label: "HTML" },
  svelte: { Icon: FileCode, color: "#FF3E00", label: "Svelte" },
  vue: { Icon: FileCode, color: "#41B883", label: "Vue" },
  py: { Icon: FileCode, color: "#3572A5", label: "Python" },
  go: { Icon: FileCode, color: "#00ADD8", label: "Go" },
  rs: { Icon: FileCode, color: "#DEA584", label: "Rust" },
  java: { Icon: FileCode, color: "#B07219", label: "Java" },
  kt: { Icon: FileCode, color: "#A97BFF", label: "Kotlin" },
  swift: { Icon: FileCode, color: "#F05138", label: "Swift" },
  php: { Icon: FileCode, color: "#777BB4", label: "PHP" },
  rb: { Icon: FileCode, color: "#CC342D", label: "Ruby" },
  c: { Icon: FileCode, color: "#A8B9CC", label: "C" },
  h: { Icon: FileCode, color: "#A8B9CC", label: "C Header" },
  cpp: { Icon: FileCode, color: "#F34B7D", label: "C++" },
  sh: { Icon: FileTerminal, color: "#89E051", label: "Shell" },
  bash: { Icon: FileTerminal, color: "#89E051", label: "Shell" },
  zsh: { Icon: FileTerminal, color: "#89E051", label: "Shell" },
  fish: { Icon: FileTerminal, color: "#89E051", label: "Fish" },
  yml: { Icon: FileCog, color: "#CB171E", label: "YAML" },
  yaml: { Icon: FileCog, color: "#CB171E", label: "YAML" },
  toml: { Icon: FileCog, color: "#9C4221", label: "TOML" },
  ini: { Icon: FileCog, color: "#8E8E93", label: "INI" },
  env: { Icon: FileCog, color: "#ECD53F", label: "Env" },
  xml: { Icon: FileCode, color: "#E37933", label: "XML" },
  svg: { Icon: FileImage, color: "#FFB13B", label: "SVG" },
  png: { Icon: FileImage, color: "#A074C4", label: "PNG" },
  jpg: { Icon: FileImage, color: "#A074C4", label: "JPEG" },
  jpeg: { Icon: FileImage, color: "#A074C4", label: "JPEG" },
  gif: { Icon: FileImage, color: "#A074C4", label: "GIF" },
  webp: { Icon: FileImage, color: "#A074C4", label: "WebP" },
  ico: { Icon: FileImage, color: "#A074C4", label: "Icon" },
  pdf: { Icon: FileType, color: "#E5252A", label: "PDF" },
  mp3: { Icon: FileAudio, color: "#EF5350", label: "Audio" },
  wav: { Icon: FileAudio, color: "#EF5350", label: "Audio" },
  mp4: { Icon: FileVideo, color: "#FD971F", label: "Video" },
  mov: { Icon: FileVideo, color: "#FD971F", label: "Video" },
  zip: { Icon: FileArchive, color: "#AFB42B", label: "Archive" },
  gz: { Icon: FileArchive, color: "#AFB42B", label: "Archive" },
  tar: { Icon: FileArchive, color: "#AFB42B", label: "Archive" },
  csv: { Icon: FileSpreadsheet, color: "#3A9B5C", label: "CSV" },
  xlsx: { Icon: FileSpreadsheet, color: "#3A9B5C", label: "Excel" },
  lock: { Icon: FileLock, color: "#8E8E93", label: "Lockfile" },
  sql: { Icon: FileCode, color: "#E38C00", label: "SQL" },
};

const byName: Record<string, FileKind> = {
  "package.json": { Icon: FileJson, color: "#E8274B", label: "JSON" },
  "bun.lock": { Icon: FileLock, color: "#FBF0DF", label: "Bun lockfile" },
  "dockerfile": { Icon: FileCog, color: "#2496ED", label: "Dockerfile" },
  "makefile": { Icon: FileTerminal, color: "#6D8086", label: "Makefile" },
  ".gitignore": { Icon: FileCog, color: "#F14E32", label: "Git" },
  "license": { Icon: FileText, color: "#D4AF37", label: "License" },
  "readme.md": { Icon: FileText, color: "#519ABA", label: "Markdown" },
};

export function fileKind(name: string): FileKind {
  const lower = name.toLowerCase();
  if (byName[lower]) return byName[lower];
  if (lower.startsWith(".env")) return byExt.env;
  const ext = lower.includes(".") ? lower.split(".").pop()! : "";
  return byExt[ext] ?? { Icon: File, color: "#8E8E93", label: ext ? ext.toUpperCase() : "File" };
}

/** iOS Files-style folder blue. */
export const FOLDER_COLOR = "#4FA3F7";
