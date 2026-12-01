import { useEffect, useRef } from "react";
import { listen } from "@tauri-apps/api/event";
import { FitAddon } from "@xterm/addon-fit";
import { Terminal } from "@xterm/xterm";
import { X } from "lucide-react";
import "@xterm/xterm/css/xterm.css";
import { useT } from "../lib/i18n";
import { ipc } from "../lib/ipc";
import { useRepo } from "../stores/repo";
import { ResizeHandle, useResizableHeight } from "./ResizeHandle";

function base64ToBytes(value: string): Uint8Array {
  const binary = atob(value);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/** 底部内嵌终端：PowerShell 跑在 Rust 端的 PTY 里，这里只负责收发。 */
export function TerminalPanel({ repo }: { repo: string }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const t = useT();
  const { height, handleProps } = useResizableHeight({
    storageKey: "firefly.terminalHeight",
    defaultHeight: 260,
    minHeight: 120,
    maxHeight: () => Math.round(window.innerHeight * 0.7),
  });

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const styles = getComputedStyle(document.documentElement);
    const readVar = (name: string, fallback: string) =>
      styles.getPropertyValue(name).trim() || fallback;

    const term = new Terminal({
      fontFamily: '"Cascadia Mono", Consolas, "JetBrains Mono", monospace',
      fontSize: 12,
      cursorBlink: true,
      scrollback: 5000,
      theme: {
        background: readVar("--bg", "#000000"),
        foreground: readVar("--fg", "#e6e6e6"),
        cursor: readVar("--accent", "#3ddc97"),
        selectionBackground: "rgba(120, 160, 255, 0.35)",
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    fit.fit();

    let disposed = false;
    const offs: Array<() => void> = [];

    void (async () => {
      // 先挂监听再启动会话，避免启动瞬间的输出丢掉
      offs.push(
        await listen<string>("terminal://data", (event) => {
          term.write(base64ToBytes(event.payload));
        }),
      );
      offs.push(
        await listen("terminal://exit", () => {
          if (!disposed) term.write("\r\n[process exited]\r\n");
        }),
      );
      if (disposed) return;

      try {
        await ipc.terminalOpen(repo, term.rows, term.cols);
        term.focus();
      } catch (error) {
        const message = (error as { message?: string }).message ?? "";
        term.writeln(`\r\n${message}`);
      }
    })();

    term.onData((data) => {
      void ipc.terminalWrite(data);
    });

    const observer = new ResizeObserver(() => {
      if (disposed) return;
      fit.fit();
      void ipc.terminalResize(term.rows, term.cols);
    });
    observer.observe(host);

    return () => {
      disposed = true;
      observer.disconnect();
      for (const off of offs) off();
      void ipc.terminalClose();
      term.dispose();
    };
  }, [repo]);

  return (
    <div className="terminal-panel-wrap" style={{ height: `${height}px` }}>
      <ResizeHandle
        orientation="horizontal"
        label={t("terminal.resize")}
        handleProps={handleProps}
        style={{ top: 0 }}
      />

      <section className="terminal-panel">
        <div className="terminal-head">
          <span className="terminal-dot" />
          <span className="terminal-title">{t("terminal.title")}</span>
          <span className="terminal-path" title={repo}>
            {repo}
          </span>
          <button
            className="icon-btn"
            title={t("terminal.close")}
            onClick={() => useRepo.getState().closeTerminal()}
          >
            <X size={13} />
          </button>
        </div>
        <div className="terminal-host" ref={hostRef} />
      </section>
    </div>
  );
}
