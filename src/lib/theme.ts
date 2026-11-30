/**
 * 外观设置：只让用户选「底色 / 文字颜色 / 亮度」三个量，
 * 面板、边框、次要文字、悬停色都由它们推导，避免二十多个变量逐个手调。
 */

export interface ThemeSettings {
  bg: string;
  fg: string;
  /** 底色亮度偏移，单位是 HSL 明度百分点 */
  brightness: number;
}

export const DEFAULT_THEME: ThemeSettings = {
  // 纯黑底 + 中性灰，接近终端的高对比观感
  bg: "#000000",
  fg: "#e6e6e6",
  brightness: 0,
};

export const THEME_PRESETS: Array<{ id: string; bg: string; fg: string }> = [
  { id: "pure-black", bg: "#000000", fg: "#e6e6e6" },
  { id: "charcoal", bg: "#16181d", fg: "#e7e9ee" },
  { id: "navy", bg: "#0b1524", fg: "#e3e9f2" },
  { id: "light-gray", bg: "#f4f5f7", fg: "#20242d" },
  { id: "warm-white", bg: "#faf7f0", fg: "#2a2620" },
];

const STORAGE_KEY = "firefly.theme";

type Rgb = [number, number, number];

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

function parseHex(value: string | null | undefined): Rgb | null {
  if (!value) return null;
  const match = /^#?([0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const n = parseInt(match[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function toHex(rgb: Rgb): string {
  const part = (value: number) =>
    Math.round(clamp(value, 0, 255)).toString(16).padStart(2, "0");
  return `#${part(rgb[0])}${part(rgb[1])}${part(rgb[2])}`;
}

function mix(a: Rgb, b: Rgb, t: number): Rgb {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function rgba(rgb: Rgb, alpha: number): string {
  return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha})`;
}

function rgbToHsl(rgb: Rgb): [number, number, number] {
  const r = rgb[0] / 255;
  const g = rgb[1] / 255;
  const b = rgb[2] / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l * 100];

  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
  else if (max === g) h = ((b - r) / d + 2) / 6;
  else h = ((r - g) / d + 4) / 6;
  return [h * 360, s * 100, l * 100];
}

function hslToRgb(h: number, s: number, l: number): Rgb {
  const sn = s / 100;
  const ln = l / 100;
  const c = (1 - Math.abs(2 * ln - 1)) * sn;
  const hp = ((((h % 360) + 360) % 360) / 60);
  const x = c * (1 - Math.abs((hp % 2) - 1));
  let rgb: [number, number, number];
  if (hp < 1) rgb = [c, x, 0];
  else if (hp < 2) rgb = [x, c, 0];
  else if (hp < 3) rgb = [0, c, x];
  else if (hp < 4) rgb = [0, x, c];
  else if (hp < 5) rgb = [x, 0, c];
  else rgb = [c, 0, x];
  const m = ln - c / 2;
  return [(rgb[0] + m) * 255, (rgb[1] + m) * 255, (rgb[2] + m) * 255];
}

/** 只改明度，保留色相和饱和度——这样面板会和底色同色系。 */
function shiftLightness(rgb: Rgb, delta: number): Rgb {
  const [h, s, l] = rgbToHsl(rgb);
  return hslToRgb(h, s, clamp(l + delta, 0, 100));
}

function luminance(rgb: Rgb): number {
  const lin = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);
}

export function loadTheme(): ThemeSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_THEME;
    const parsed = JSON.parse(raw) as Partial<ThemeSettings>;
    return {
      bg: parseHex(parsed.bg) ? (parsed.bg as string) : DEFAULT_THEME.bg,
      fg: parseHex(parsed.fg) ? (parsed.fg as string) : DEFAULT_THEME.fg,
      brightness: Number.isFinite(parsed.brightness)
        ? clamp(Math.round(parsed.brightness as number), -25, 25)
        : 0,
    };
  } catch {
    return DEFAULT_THEME;
  }
}

export function saveTheme(theme: ThemeSettings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(theme));
  } catch {
    // 存不下（隐私模式等）就只在本会话生效
  }
}

export function applyTheme(theme: ThemeSettings): void {
  const bg = parseHex(theme.bg) ?? (parseHex(DEFAULT_THEME.bg) as Rgb);
  const fg = parseHex(theme.fg) ?? (parseHex(DEFAULT_THEME.fg) as Rgb);
  const base = shiftLightness(bg, theme.brightness);
  const light = luminance(base) > 0.45;

  // 面板/边框朝文字颜色的方向偏移：深色主题变亮、浅色主题变暗
  const dir = luminance(fg) > luminance(base) ? 1 : -1;
  const surface = (step: number) => toHex(shiftLightness(base, dir * step));

  // 浅色底上亮绿看不清，换成深一点的绿；深色底维持原来的亮绿
  const accent = light ? ([20, 122, 82] as Rgb) : ([61, 220, 151] as Rgb);
  const accentStrong = light ? ([16, 100, 68] as Rgb) : ([47, 191, 130] as Rgb);
  // 浅色底上文字需要更深一些才够对比度
  const mutedMix = light ? 0.72 : 0.7;
  const faintMix = light ? 0.62 : 0.52;

  // diff 增删：整行文本着色，保证在纯黑底上也能一眼分辨
  const danger = light ? ([194, 54, 54] as Rgb) : ([248, 113, 113] as Rgb);
  const addFg = light ? shiftLightness(accent, -14) : shiftLightness(accent, 10);
  const delFg = light ? shiftLightness(danger, -8) : shiftLightness(danger, 10);

  const vars: Record<string, string> = {
    "--bg": toHex(base),
    "--panel": surface(2.7),
    "--panel-2": surface(5.3),
    "--panel-3": surface(7.6),
    "--border": surface(12),
    "--border-strong": surface(19),
    "--border-hover": surface(27),
    "--input": toHex(base),
    "--fg": toHex(fg),
    "--muted": toHex(mix(base, fg, mutedMix)),
    "--faint": toHex(mix(base, fg, faintMix)),
    "--hover": rgba(fg, 0.06),
    "--selected": rgba(fg, 0.085),
    "--selected-bar": rgba(fg, 0.85),
    "--gutter": rgba(fg, 0.03),
    "--accent": toHex(accent),
    "--accent-strong": toHex(accentStrong),
    "--accent-soft": rgba(accent, 0.12),
    "--accent-border": rgba(accent, 0.3),
    "--accent-fg": light ? "#ffffff" : "#0b1a13",
    "--danger": toHex(danger),
    "--danger-soft": rgba(danger, 0.12),
    "--diff-add-bg": rgba(accent, 0.16),
    "--diff-del-bg": rgba(danger, 0.16),
    "--diff-add-fg": toHex(addFg),
    "--diff-del-fg": toHex(delFg),
  };

  const root = document.documentElement;
  for (const [name, value] of Object.entries(vars)) {
    root.style.setProperty(name, value);
  }
  // 让滚动条、原生输入框跟着明暗走
  root.style.colorScheme = light ? "light" : "dark";
}
