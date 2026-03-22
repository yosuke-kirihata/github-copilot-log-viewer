use serde::{Deserialize, Serialize};
use std::path::Path;
use tauri::State;

use crate::AppState;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceInfo {
    pub id: String,
    pub folder: String,
    pub session_count: usize,
    pub last_modified: Option<i64>,
}

#[tauri::command]
pub async fn list_workspaces(state: State<'_, AppState>) -> Result<Vec<WorkspaceInfo>, String> {
    let storage_dir = state
        .storage_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    scan_workspaces(&storage_dir).await
}

#[tauri::command]
pub async fn get_workspace_folder(
    workspace_id: String,
    state: State<'_, AppState>,
) -> Result<String, String> {
    let storage_dir = state
        .storage_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    if !is_safe_id(&workspace_id) {
        return Err("Invalid workspace ID".to_string());
    }
    let ws_dir = Path::new(&storage_dir).join(&workspace_id);
    Ok(read_workspace_folder(&ws_dir).await)
}

fn is_safe_id(id: &str) -> bool {
    !id.is_empty() && id.chars().all(|c| c.is_alphanumeric() || c == '_' || c == '-')
}

async fn scan_workspaces(storage_dir: &str) -> Result<Vec<WorkspaceInfo>, String> {
    let storage_path = Path::new(storage_dir);

    let mut entries = tokio::fs::read_dir(storage_path)
        .await
        .map_err(|e| format!("Cannot read storage dir '{}': {}", storage_dir, e))?;

    // ワークスペース一覧を収集してから並列処理する
    let mut dirs: Vec<(String, std::path::PathBuf)> = Vec::new();
    while let Some(entry) = entries.next_entry().await.map_err(|e| e.to_string())? {
        let meta = entry.metadata().await.map_err(|e| e.to_string())?;
        if meta.is_dir() {
            let ws_id = entry.file_name().to_string_lossy().to_string();
            dirs.push((ws_id, entry.path()));
        }
    }

    // 各ワークスペースを並列スキャン
    let tasks: Vec<_> = dirs
        .into_iter()
        .map(|(ws_id, ws_dir)| {
            tokio::spawn(async move {
                let folder = read_workspace_folder(&ws_dir).await;
                let (session_count, last_modified) = count_sessions_and_date(&ws_dir).await;
                WorkspaceInfo { id: ws_id, folder, session_count, last_modified }
            })
        })
        .collect();

    let mut results: Vec<WorkspaceInfo> = Vec::new();
    for task in tasks {
        match task.await {
            Ok(info) => results.push(info),
            Err(e) => eprintln!("[workspace] スキャンタスク失敗: {e}"),
        }
    }

    results.sort_by(|a, b| match (&b.last_modified, &a.last_modified) {
        (Some(bt), Some(at)) => bt.cmp(at),
        (Some(_), None) => std::cmp::Ordering::Less,
        (None, Some(_)) => std::cmp::Ordering::Greater,
        (None, None) => a.folder.cmp(&b.folder),
    });

    Ok(results)
}

pub async fn read_workspace_folder(ws_dir: &Path) -> String {
    let workspace_json = ws_dir.join("workspace.json");
    match tokio::fs::read_to_string(&workspace_json).await {
        Ok(content) => {
            let parsed: serde_json::Value =
                serde_json::from_str(&content).unwrap_or(serde_json::Value::Null);
            let raw_folder = parsed
                .get("folder")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            let decoded = urlencoding::decode(&raw_folder)
                .map(|s| s.into_owned())
                .unwrap_or(raw_folder);
            decoded.trim_start_matches("file://").to_string()
        }
        Err(e) => {
            eprintln!("[workspace] workspace.json 読み取り失敗 ({}): {e}", workspace_json.display());
            "(unknown)".to_string()
        }
    }
}

async fn count_sessions_and_date(ws_dir: &Path) -> (usize, Option<i64>) {
    let sessions_dir = ws_dir.join("chatSessions");

    let mut dir_entries = match tokio::fs::read_dir(&sessions_dir).await {
        Ok(d) => d,
        Err(_) => return (0, None),
    };

    let mut files: Vec<String> = Vec::new();
    while let Ok(Some(entry)) = dir_entries.next_entry().await {
        let name = entry.file_name().to_string_lossy().to_string();
        if name.ends_with(".json") || name.ends_with(".jsonl") {
            files.push(name);
        }
    }

    // Prefer .jsonl over .json for the same session ID
    let mut seen = std::collections::HashSet::new();
    let mut session_files: Vec<String> = Vec::new();
    for ext in &["jsonl", "json"] {
        for f in &files {
            if f.ends_with(&format!(".{}", ext)) {
                let id = f[..f.len() - ext.len() - 1].to_string();
                if seen.insert(id) {
                    session_files.push(f.clone());
                }
            }
        }
    }

    let session_count = session_files.len();
    let mut last_modified: Option<i64> = None;

    for f in &session_files {
        let file_path = sessions_dir.join(f);
        if let Some(date) = peek_session_date(&file_path).await {
            match last_modified {
                None => last_modified = Some(date),
                Some(current) if date > current => last_modified = Some(date),
                _ => {}
            }
        }
    }

    (session_count, last_modified)
}

pub async fn peek_session_date(file_path: &Path) -> Option<i64> {
    let ext = file_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("");

    if ext == "jsonl" {
        // kind:0 の行（先頭行）だけ読めば creationDate が取れる
        use tokio::io::AsyncBufReadExt;
        let file = tokio::fs::File::open(file_path).await.ok()?;
        let mut reader = tokio::io::BufReader::new(file);
        let mut line = String::new();
        reader.read_line(&mut line).await.ok()?;
        let parsed: serde_json::Value = serde_json::from_str(line.trim()).ok()?;
        if parsed.get("kind").and_then(|v| v.as_u64()) == Some(0) {
            return parsed
                .get("v")
                .and_then(|v| v.get("creationDate"))
                .and_then(|d| d.as_i64());
        }
    } else {
        let content = tokio::fs::read_to_string(file_path).await.ok()?;
        if let Ok(parsed) = serde_json::from_str::<serde_json::Value>(&content) {
            return parsed
                .get("requests")
                .and_then(|r| r.as_array())
                .and_then(|arr| arr.first())
                .and_then(|req| req.get("timestamp"))
                .and_then(|t| t.as_i64());
        }
    }

    None
}
