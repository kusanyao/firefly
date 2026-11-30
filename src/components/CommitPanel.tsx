import { useState } from "react";
import { groupChanges } from "../lib/changes";
import { useT } from "../lib/i18n";
import { useRepo } from "../stores/repo";

export function CommitPanel() {
  const [message, setMessage] = useState("");
  const [amend, setAmend] = useState(false);
  const status = useRepo((s) => s.status);
  const busy = useRepo((s) => s.busy);
  const t = useT();

  const stagedCount = groupChanges(status).staged.length;
  const canCommit = message.trim().length > 0 && stagedCount > 0 && !busy;

  const doCommit = async () => {
    if (!canCommit) return;
    const ok = await useRepo.getState().commit(message, amend);
    if (ok) {
      setMessage("");
      setAmend(false);
    }
  };

  return (
    <div className="commit-panel">
      <textarea
        className="input commit-message"
        placeholder={t("commit.placeholder")}
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        onKeyDown={(event) => {
          if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
            event.preventDefault();
            void doCommit();
          }
        }}
        spellCheck={false}
      />
      <div className="commit-actions">
        <label className={`checkbox${status?.initial ? " disabled" : ""}`}>
          <input
            type="checkbox"
            checked={amend}
            disabled={Boolean(status?.initial)}
            onChange={(event) => setAmend(event.target.checked)}
          />
          {t("commit.amend")}
        </label>
        <span className="muted">{t("commit.stagedCount", { count: stagedCount })}</span>
        <div className="spacer" />
        <button className="btn btn-primary" disabled={!canCommit} onClick={() => void doCommit()}>
          {busy ? t("commit.committing") : t("commit.submit")}
        </button>
      </div>
    </div>
  );
}
