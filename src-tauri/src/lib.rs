mod commands;
mod error;
mod git;
mod state;
mod storage;
mod terminal;
mod watcher;

use tauri::Manager;

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app.path().app_data_dir()?;
            std::fs::create_dir_all(&data_dir)?;
            let store = storage::Store::load(&data_dir);
            app.manage(state::AppState::new(store, data_dir));
            Ok(())
        })
        .on_window_event(|window, event| {
            // 关窗口时把 PTY 里的 PowerShell 一起收掉，避免留下孤儿进程
            if matches!(event, tauri::WindowEvent::CloseRequested { .. }) {
                if let Some(state) = window.app_handle().try_state::<state::AppState>() {
                    if let Ok(mut slot) = state.terminal.lock() {
                        if let Some(mut session) = slot.take() {
                            session.kill();
                        }
                    }
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::app_init,
            commands::repo_open,
            commands::repo_status,
            commands::repo_diff,
            commands::stage_file,
            commands::unstage_file,
            commands::discard_file,
            commands::stage_all,
            commands::unstage_all,
            commands::toggle_hunk,
            commands::toggle_lines,
            commands::repo_conflict,
            commands::resolve_conflict_block,
            commands::take_conflict_side,
            commands::mark_conflict_resolved,
            commands::terminal_open,
            commands::terminal_write,
            commands::terminal_resize,
            commands::terminal_close,
            commands::commit,
            commands::reset_to,
            commands::repo_log,
            commands::all_commits,
            commands::commit_files,
            commands::commit_diff,
            commands::repo_branches,
            commands::repo_remote_branches,
            commands::fetch_remotes,
            commands::pull_current,
            commands::push_current,
            commands::checkout_remote_branch,
            commands::checkout_branch,
            commands::create_branch,
            commands::delete_branch,
            commands::merge_branch,
            commands::abort_merge,
            commands::rebase_branch,
            commands::abort_rebase,
            commands::cherry_pick,
            commands::abort_cherry_pick,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
