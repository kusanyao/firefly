use portable_pty::{native_pty_system, Child, CommandBuilder, MasterPty, PtySize};
use std::io::{Read, Write};
use tauri::{AppHandle, Emitter};

/// 一个内嵌终端会话：PowerShell 跑在 PTY 里，输出以 base64 推给前端。
pub struct TerminalSession {
    pub writer: Box<dyn Write + Send>,
    pub master: Box<dyn MasterPty + Send>,
    pub child: Box<dyn Child + Send + Sync>,
}

impl TerminalSession {
    pub fn kill(&mut self) {
        let _ = self.child.kill();
    }
}

/// 在 `repo` 目录启动一个 PowerShell 会话，输出通过事件推给前端。
pub fn spawn(app: AppHandle, repo: &str, rows: u16, cols: u16) -> Result<TerminalSession, String> {
    spawn_with(repo, rows, cols, move |chunk| match chunk {
        Some(bytes) => {
            let _ = app.emit("terminal://data", encode_base64(bytes));
        }
        None => {
            let _ = app.emit("terminal://exit", ());
        }
    })
}

/// 与 `spawn` 相同，但输出交给回调处理（便于测试）。`None` 表示进程退出。
pub fn spawn_with<F>(
    repo: &str,
    rows: u16,
    cols: u16,
    on_output: F,
) -> Result<TerminalSession, String>
where
    F: FnMut(Option<&[u8]>) + Send + 'static,
{
    let mut cmd = CommandBuilder::new("powershell.exe");
    cmd.arg("-NoLogo");
    spawn_pty(repo, rows, cols, cmd, on_output)
}

/// 用给定命令启动 PTY。正式运行用 PowerShell，测试里用 `cmd /c` 之类不交互的命令。
fn spawn_pty<F>(
    repo: &str,
    rows: u16,
    cols: u16,
    mut cmd: CommandBuilder,
    mut on_output: F,
) -> Result<TerminalSession, String>
where
    F: FnMut(Option<&[u8]>) + Send + 'static,
{
    let pty_system = native_pty_system();
    let pair = pty_system
        .openpty(PtySize {
            rows: rows.max(4),
            cols: cols.max(20),
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|e| format!("无法创建终端：{e}"))?;

    cmd.cwd(repo);

    let child = pair
        .slave
        .spawn_command(cmd)
        .map_err(|e| format!("无法启动 PowerShell：{e}"))?;
    drop(pair.slave);

    let mut reader = pair
        .master
        .try_clone_reader()
        .map_err(|e| format!("无法读取终端输出：{e}"))?;
    let writer = pair
        .master
        .take_writer()
        .map_err(|e| format!("无法写入终端：{e}"))?;

    // 独线程读输出：直接传原始字节，编码交给调用方，避免多字节 UTF-8 被读边界切断
    std::thread::spawn(move || {
        let mut buf = [0u8; 8192];
        loop {
            match reader.read(&mut buf) {
                Ok(0) | Err(_) => break,
                Ok(n) => on_output(Some(&buf[..n])),
            }
        }
        on_output(None);
    });

    Ok(TerminalSession {
        writer,
        master: pair.master,
        child,
    })
}

fn encode_base64(input: &[u8]) -> String {
    const TABLE: &[u8; 64] =
        b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity(input.len().div_ceil(3) * 4);
    for chunk in input.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[(n >> 18) as usize & 63] as char);
        out.push(TABLE[(n >> 12) as usize & 63] as char);
        out.push(if chunk.len() > 1 {
            TABLE[(n >> 6) as usize & 63] as char
        } else {
            '='
        });
        out.push(if chunk.len() > 2 {
            TABLE[n as usize & 63] as char
        } else {
            '='
        });
    }
    out
}

#[cfg(test)]
mod tests {
    use super::{encode_base64, spawn_pty};
    use std::io::Write;
    use std::sync::{Arc, Mutex};
    use std::time::{Duration, Instant};

    #[test]
    fn encodes_base64_with_padding() {
        assert_eq!(encode_base64(b""), "");
        assert_eq!(encode_base64(b"f"), "Zg==");
        assert_eq!(encode_base64(b"fo"), "Zm8=");
        assert_eq!(encode_base64(b"foo"), "Zm9v");
        assert_eq!(encode_base64(b"foobar"), "Zm9vYmFy");
        // 含中文的多字节内容
        assert_eq!(encode_base64("中".as_bytes()), "5Lit");
    }

    #[test]
    fn pty_round_trips_output() {
        let dir = std::env::temp_dir().join(format!("firefly-pty-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();

        let collected = Arc::new(Mutex::new(Vec::<u8>::new()));
        let sink = collected.clone();

        // 用 cmd /c 而不是交互式 PowerShell：后者启动时会发 CSI 6n 等待终端回复，
        // 测试里没有模拟终端会卡住；真实界面里由 xterm.js 负责应答。
        let mut cmd = super::CommandBuilder::new("cmd.exe");
        cmd.args(["/c", "echo", "hello-pty"]);

        let mut session = spawn_pty(dir.to_str().unwrap(), 24, 80, cmd, move |chunk| {
            if let Some(bytes) = chunk {
                sink.lock().unwrap().extend_from_slice(bytes);
            }
        })
        .unwrap();

        let start = Instant::now();
        let mut found = false;
        let mut answered_dsr = false;
        while start.elapsed() < Duration::from_secs(20) {
            let text = String::from_utf8_lossy(&collected.lock().unwrap()).to_string();
            if text.contains("hello-pty") {
                found = true;
                break;
            }
            // ConPTY 启动时会发 CSI 6n 查询光标位置并等回复，真实界面由 xterm.js 应答
            if !answered_dsr && text.contains("\u{1b}[6n") {
                session.writer.write_all(b"\x1b[1;1R").unwrap();
                session.writer.flush().unwrap();
                answered_dsr = true;
            }
            std::thread::sleep(Duration::from_millis(50));
        }

        // 无论断言是否通过都先收掉子进程，避免测试进程被拖住
        session.kill();
        drop(session);
        let output = String::from_utf8_lossy(&collected.lock().unwrap()).to_string();
        let _ = std::fs::remove_dir_all(&dir);
        assert!(found, "PTY 没有输出：{output:?}");
    }
}
