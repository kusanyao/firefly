import { useLocale, useT } from "../lib/i18n";
import { useRepo } from "../stores/repo";

const REPO_URL = "https://github.com/kusanyao/firefly";

/** 关于对话框：版本号、项目地址、许可证，以及界面语言切换。 */
export function AboutDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const version = useRepo((s) => s.version);
  const locale = useLocale((s) => s.locale);
  const setLocale = useLocale((s) => s.setLocale);
  const t = useT();

  if (!open) return null;

  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal about-modal" onMouseDown={(event) => event.stopPropagation()}>
        <div className="about-name">{t("about.name")}</div>
        <div className="about-version">{t("about.version", { version: version || "—" })}</div>

        <p className="about-desc">{t("about.desc")}</p>

        <div className="about-row">{t("about.tech")}</div>
        <div className="about-row">
          <span className="about-label">{t("about.repo")}</span>
          <span className="about-link">{REPO_URL}</span>
        </div>
        <div className="about-row">{t("about.license")}</div>

        <div className="about-lang">
          <span className="about-label">{t("about.language")}</span>
          <button
            className={`btn btn-sm${locale === "en" ? " btn-primary" : ""}`}
            onClick={() => setLocale("en")}
          >
            English
          </button>
          <button
            className={`btn btn-sm${locale === "zh" ? " btn-primary" : ""}`}
            onClick={() => setLocale("zh")}
          >
            中文
          </button>
        </div>

        <div className="modal-actions">
          <button className="btn" onClick={onClose}>
            {t("common.close")}
          </button>
        </div>
      </div>
    </div>
  );
}
