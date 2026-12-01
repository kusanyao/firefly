import { useState } from "react";
import { History } from "lucide-react";
import { groupChanges } from "../lib/changes";
import { useT } from "../lib/i18n";
import { ipc } from "../lib/ipc";
import { useRepo } from "../stores/repo";

export function CommitPanel() {
  const [message, setMessage] = useState("");
  const [amend, setAmend] = useState(false);
  const status = useRepo((s) => s.status);
  const busy = useRepo((s) => s.busy);
  const t = useT();

  const stagedCount = groupChanges(status).staged.length;
  // 合并 / 遴选冲突解决后，git 已经准备好了提交信息，允许留空直接提交
  const gitHasMessage = Boolean(status?.merging || status?.cherryPicking);
  const canCommit = stagedCount > 0 && !busy && (message.trim().length > 0 || gitHasMessage);

  // 把 HEAD 的提交信息（标题 + 正文）填进输入框，amend 时最常用
  const fillLastMessage = async () => {
    const repo = useRepo.getState().repo;
    if (!repo) return;
    try {
      const [last] = await ipc.repoLog(repo, 1);
      if (!last) return;
      setMessage(last.body ? `${last.subject}\n\n${last.body}` : last.subject);
    } catch {
      // 读不到就保持原样，不打扰
    }
  };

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
        placeholder={gitHasMessage ? t("commit.placeholderPrepared") : t("commit.placeholder")}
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
            onChange={(event) => {
              const checked = event.target.checked;
              setAmend(checked);
              // 勾上修正且输入框还空着时，直接把上次的提交信息带进来
              if (checked && !message.trim()) void fillLastMessage();
            }}
          />
          {t("commit.amend")}
        </label>
        <span className="muted">{t("commit.stagedCount", { count: stagedCount })}</span>
        <button
          className="icon-btn"
          title={t("commit.fillLast")}
          disabled={Boolean(status?.initial)}
          onClick={() => void fillLastMessage()}
        >
          <History size={13} />
        </button>
        <div className="spacer" />
        <button className="btn btn-primary" disabled={!canCommit} onClick={() => void doCommit()}>
          {busy ? t("commit.committing") : t("commit.submit")}
        </button>
      </div>
    </div>
  );
}
