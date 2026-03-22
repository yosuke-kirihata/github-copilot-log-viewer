mod commands;

use std::sync::Mutex;
use commands::{session, workspace};

pub struct AppState {
    pub storage_dir: Mutex<String>,
}

pub fn run() {
    tauri::Builder::default()
        .manage(AppState {
            storage_dir: Mutex::new(default_storage_dir()),
        })
        .invoke_handler(tauri::generate_handler![
            workspace::list_workspaces,
            workspace::get_workspace_folder,
            session::list_sessions,
            session::get_session,
            session::get_storage_dir,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

fn default_storage_dir() -> String {
    if let Ok(dir) = std::env::var("STORAGE_DIR") {
        return dir;
    }

    #[cfg(target_os = "macos")]
    {
        dirs::home_dir()
            .map(|h| h.join("Library/Application Support/Code/User/workspaceStorage"))
            .unwrap_or_else(|| std::path::PathBuf::from("workspaceStorage"))
            .to_string_lossy()
            .to_string()
    }

    #[cfg(target_os = "windows")]
    {
        dirs::data_dir()
            .map(|d| d.join("Code/User/workspaceStorage"))
            .unwrap_or_else(|| std::path::PathBuf::from("workspaceStorage"))
            .to_string_lossy()
            .to_string()
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows")))]
    {
        dirs::config_dir()
            .map(|d| d.join("Code/User/workspaceStorage"))
            .unwrap_or_else(|| std::path::PathBuf::from("workspaceStorage"))
            .to_string_lossy()
            .to_string()
    }
}
