import { useEffect, useRef, useState } from "react";
import { Palette } from "lucide-react";
import { useT } from "../lib/i18n";
import {
  applyTheme,
  DEFAULT_THEME,
  loadTheme,
  saveTheme,
  THEME_PRESETS,
  type ThemeSettings,
} from "../lib/theme";

/** 顶栏的「外观」按钮 + 弹出面板：底色、文字颜色、亮度，改完立即生效并记住。 */
export function ThemePanel() {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeSettings>(() => loadTheme());
  const wrapRef = useRef<HTMLDivElement>(null);
  const t = useT();

  const update = (patch: Partial<ThemeSettings>) => {
    const next = { ...theme, ...patch };
    setTheme(next);
    applyTheme(next);
    saveTheme(next);
  };

  useEffect(() => {
    if (!open) return;
    const onMouseDown = (event: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onMouseDown);
    return () => document.removeEventListener("mousedown", onMouseDown);
  }, [open]);

  return (
    <div className="theme-wrap" ref={wrapRef}>
      <button
        className="icon-btn"
        title={t("theme.button")}
        onClick={() => setOpen((value) => !value)}
      >
        <Palette size={14} />
      </button>

      {open && (
        <div className="theme-pop">
          <div className="theme-title">{t("theme.title")}</div>

          <div className="theme-row">
            <span className="theme-label">{t("theme.presets")}</span>
            <div className="theme-presets">
              {THEME_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  className="theme-preset"
                  title={t(`preset.${preset.id}`)}
                  style={{ background: preset.bg, color: preset.fg }}
                  onClick={() => update({ bg: preset.bg, fg: preset.fg })}
                >
                  Aa
                </button>
              ))}
            </div>
          </div>

          <label className="theme-row">
            <span className="theme-label">{t("theme.bg")}</span>
            <input
              type="color"
              className="theme-color"
              value={theme.bg}
              onChange={(event) => update({ bg: event.target.value })}
            />
            <span className="theme-value">{theme.bg}</span>
          </label>

          <label className="theme-row">
            <span className="theme-label">{t("theme.fg")}</span>
            <input
              type="color"
              className="theme-color"
              value={theme.fg}
              onChange={(event) => update({ fg: event.target.value })}
            />
            <span className="theme-value">{theme.fg}</span>
          </label>

          <label className="theme-row">
            <span className="theme-label">{t("theme.brightness")}</span>
            <input
              type="range"
              className="theme-range"
              min={-25}
              max={25}
              step={1}
              value={theme.brightness}
              onChange={(event) => update({ brightness: Number(event.target.value) })}
            />
            <span className="theme-value">
              {theme.brightness > 0 ? `+${theme.brightness}` : theme.brightness}
            </span>
          </label>

          <div className="theme-actions">
            <button className="btn btn-sm" onClick={() => update({ ...DEFAULT_THEME })}>
              {t("theme.reset")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
