use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::Path;
use tauri::State;

use crate::AppState;

const BLOCKED_KEYS: &[&str] = &["__proto__", "constructor", "prototype"];
const MAX_ARRAY_INDEX: usize = 100_000;
const MAX_FILE_SIZE: u64 = 50 * 1024 * 1024; // 50 MB

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolCall {
    pub name: String,
    pub arguments: String,
    pub output: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatMessage {
    pub role: String,
    pub text: String,
    pub tool_calls: Option<Vec<ToolCall>>,
    pub timestamp: Option<i64>,
    pub model_id: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChatSession {
    pub id: String,
    pub workspace_id: String,
    pub title: String,
    pub created_at: Option<i64>,
    pub model_id: String,
    pub messages: Vec<ChatMessage>,
    pub source: String,
}

// ──────────────────────────────────────────────
// Tauri IPC commands
// ──────────────────────────────────────────────

#[tauri::command]
pub async fn list_sessions(
    workspace_id: String,
    state: State<'_, AppState>,
) -> Result<Vec<ChatSession>, String> {
    let storage_dir = state
        .storage_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    if !is_safe_id(&workspace_id) {
        return Err("Invalid workspace ID".to_string());
    }

    let sessions_dir = Path::new(&storage_dir)
        .join(&workspace_id)
        .join("chatSessions");

    let mut dir_entries = match tokio::fs::read_dir(&sessions_dir).await {
        Ok(d) => d,
        Err(_) => return Ok(Vec::new()),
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

    let mut sessions: Vec<ChatSession> = Vec::new();
    for name in &session_files {
        let file_path = sessions_dir.join(name);
        let session_id = if name.ends_with(".jsonl") {
            name[..name.len() - 6].to_string()
        } else {
            name[..name.len() - 5].to_string()
        };

        match parse_session_file(&file_path, &session_id, &workspace_id).await {
            Ok(session) => sessions.push(session),
            Err(e) => eprintln!("[session] Skipping {}: {}", name, e),
        }
    }

    sessions.sort_by(|a, b| {
        let ta = a.created_at.unwrap_or(0);
        let tb = b.created_at.unwrap_or(0);
        tb.cmp(&ta)
    });

    Ok(sessions)
}

#[tauri::command]
pub async fn get_session(
    workspace_id: String,
    session_id: String,
    state: State<'_, AppState>,
) -> Result<Option<ChatSession>, String> {
    let storage_dir = state
        .storage_dir
        .lock()
        .map_err(|e| e.to_string())?
        .clone();
    if !is_safe_id(&workspace_id) || !is_safe_id(&session_id) {
        return Err("Invalid ID".to_string());
    }

    let sessions_dir = Path::new(&storage_dir)
        .join(&workspace_id)
        .join("chatSessions");

    for ext in &["jsonl", "json"] {
        let file_path = sessions_dir.join(format!("{}.{}", session_id, ext));
        if tokio::fs::metadata(&file_path).await.is_ok() {
            match parse_session_file(&file_path, &session_id, &workspace_id).await {
                Ok(session) => return Ok(Some(session)),
                Err(_) => return Ok(None),
            }
        }
    }

    Ok(None)
}

#[tauri::command]
pub async fn get_storage_dir(state: State<'_, AppState>) -> Result<String, String> {
    state
        .storage_dir
        .lock()
        .map_err(|e| e.to_string())
        .map(|s| s.clone())
}

// ──────────────────────────────────────────────
// Session parsing
// ──────────────────────────────────────────────

fn is_safe_id(id: &str) -> bool {
    !id.is_empty() && id.chars().all(|c| c.is_alphanumeric() || c == '_' || c == '-')
}

async fn parse_session_file(
    file_path: &Path,
    session_id: &str,
    workspace_id: &str,
) -> Result<ChatSession, String> {
    let meta = tokio::fs::metadata(file_path)
        .await
        .map_err(|e| e.to_string())?;
    if meta.len() > MAX_FILE_SIZE {
        return Err(format!("File too large: {} bytes", meta.len()));
    }

    let content = tokio::fs::read_to_string(file_path)
        .await
        .map_err(|e| e.to_string())?;

    let ext = file_path
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("");

    if ext == "jsonl" {
        parse_jsonl_session(&content, session_id, workspace_id)
    } else {
        parse_json_session(&content, session_id, workspace_id)
    }
}

fn parse_json_session(
    content: &str,
    session_id: &str,
    workspace_id: &str,
) -> Result<ChatSession, String> {
    let raw: Value = serde_json::from_str(content).map_err(|e| e.to_string())?;

    let requests = raw
        .get("requests")
        .and_then(|v| v.as_array())
        .cloned()
        .unwrap_or_default();

    let first_req = requests.first();
    let model_id = first_req
        .and_then(|r| {
            r.get("result")
                .and_then(|res| res.get("metadata"))
                .and_then(|m| m.get("modelId"))
                .and_then(|v| v.as_str())
        })
        .or_else(|| {
            first_req
                .and_then(|r| r.get("modelId"))
                .and_then(|v| v.as_str())
        })
        .unwrap_or("")
        .to_string();

    let created_at = first_req
        .and_then(|r| r.get("timestamp"))
        .and_then(|v| v.as_i64());

    let title = first_req
        .and_then(|r| r.get("message"))
        .and_then(|m| m.get("text"))
        .and_then(|v| v.as_str())
        .map(|s| s.chars().take(60).collect::<String>())
        .filter(|s| !s.is_empty())
        .unwrap_or_else(|| "(no title)".to_string());

    let messages = build_messages(&requests);

    Ok(ChatSession {
        id: session_id.to_string(),
        workspace_id: workspace_id.to_string(),
        title,
        created_at,
        model_id,
        messages,
        source: "json".to_string(),
    })
}

fn parse_jsonl_session(
    content: &str,
    session_id: &str,
    workspace_id: &str,
) -> Result<ChatSession, String> {
    let mut state = Value::Object(serde_json::Map::new());

    for line in content.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        let parsed: Value = match serde_json::from_str(line) {
            Ok(v) => v,
            Err(_) => continue,
        };

        let kind = parsed.get("kind").and_then(|v| v.as_u64());

        match kind {
            Some(0) => {
                // Initial snapshot: copy all fields from v into state
                if let Some(v_obj) = parsed.get("v").and_then(|v| v.as_object()) {
                    if let Some(state_obj) = state.as_object_mut() {
                        for (k, v) in v_obj {
                            state_obj.insert(k.clone(), v.clone());
                        }
                    }
                }
            }
            Some(1) => {
                // Value update patch
                if let Some(k_arr) = parsed.get("k").and_then(|v| v.as_array()) {
                    let path: Vec<Value> = k_arr.clone();
                    let v = parsed.get("v").cloned().unwrap_or(Value::Null);
                    set_at_path(&mut state, &path, v);
                }
            }
            Some(2) => {
                // Array insert patch
                if let Some(k_arr) = parsed.get("k").and_then(|v| v.as_array()) {
                    let path: Vec<Value> = k_arr.clone();
                    let v = parsed.get("v").cloned().unwrap_or(Value::Null);
                    let insert_index = parsed
                        .get("i")
                        .and_then(|v| v.as_u64())
                        .map(|n| n as usize)
                        .unwrap_or(usize::MAX);
                    insert_at_path(&mut state, &path, insert_index, v);
                }
            }
            _ => {}
        }
    }

    let empty_arr = Value::Array(Vec::new());
    let requests = state
        .get("requests")
        .and_then(|v| v.as_array())
        .unwrap_or_else(|| empty_arr.as_array().unwrap())
        .clone();

    let custom_title = state
        .get("customTitle")
        .and_then(|v| v.as_str())
        .filter(|s| !s.is_empty())
        .map(|s| s.to_string());

    let title = custom_title
        .or_else(|| {
            requests
                .first()
                .and_then(|r| r.get("message"))
                .and_then(|m| m.get("text"))
                .and_then(|v| v.as_str())
                .map(|s| s.chars().take(60).collect::<String>())
                .filter(|s| !s.is_empty())
        })
        .unwrap_or_else(|| "(no title)".to_string());

    // Model ID priority: inputState.selectedModel.identifier > selectedModel > first request
    let model_id = state
        .get("inputState")
        .and_then(|v| v.get("selectedModel"))
        .and_then(|v| v.get("identifier"))
        .and_then(|v| v.as_str())
        .or_else(|| state.get("selectedModel").and_then(|v| v.as_str()))
        .or_else(|| {
            requests.first().and_then(|r| {
                r.get("result")
                    .and_then(|res| res.get("metadata"))
                    .and_then(|m| m.get("modelId"))
                    .and_then(|v| v.as_str())
            })
        })
        .or_else(|| {
            requests
                .first()
                .and_then(|r| r.get("modelId"))
                .and_then(|v| v.as_str())
        })
        .unwrap_or("")
        .to_string();

    let created_at = state
        .get("creationDate")
        .and_then(|v| v.as_i64());

    let messages = build_messages(&requests);

    Ok(ChatSession {
        id: session_id.to_string(),
        workspace_id: workspace_id.to_string(),
        title,
        created_at,
        model_id,
        messages,
        source: "jsonl".to_string(),
    })
}

// ──────────────────────────────────────────────
// JSONL patch application
// ──────────────────────────────────────────────

fn set_at_path(node: &mut Value, path: &[Value], value: Value) {
    if path.is_empty() {
        return;
    }

    if path.len() == 1 {
        match &path[0] {
            Value::String(k) => {
                if BLOCKED_KEYS.contains(&k.as_str()) {
                    return;
                }
                if let Some(obj) = node.as_object_mut() {
                    obj.insert(k.clone(), value);
                }
            }
            Value::Number(n) => {
                let idx = n.as_u64().unwrap_or(0) as usize;
                if idx > MAX_ARRAY_INDEX {
                    return;
                }
                if let Some(arr) = node.as_array_mut() {
                    while arr.len() <= idx {
                        arr.push(Value::Null);
                    }
                    arr[idx] = value;
                }
            }
            _ => {}
        }
        return;
    }

    let key = path[0].clone();
    let rest = &path[1..];
    let next_is_num = matches!(&path[1], Value::Number(_));

    match key {
        Value::String(k) => {
            if BLOCKED_KEYS.contains(&k.as_str()) {
                return;
            }
            if let Some(obj) = node.as_object_mut() {
                let needs_init = obj
                    .get(k.as_str())
                    .map_or(true, |v| v.is_null());
                if needs_init {
                    let new_val = if next_is_num {
                        Value::Array(Vec::new())
                    } else {
                        Value::Object(serde_json::Map::new())
                    };
                    obj.insert(k.clone(), new_val);
                }
                if let Some(child) = obj.get_mut(k.as_str()) {
                    set_at_path(child, rest, value);
                }
            }
        }
        Value::Number(n) => {
            let idx = n.as_u64().unwrap_or(0) as usize;
            if idx > MAX_ARRAY_INDEX {
                return;
            }
            if let Some(arr) = node.as_array_mut() {
                while arr.len() <= idx {
                    arr.push(Value::Null);
                }
                if arr[idx].is_null() {
                    let next_is_num = rest.first().map_or(false, |v| v.is_number());
                    arr[idx] = if next_is_num {
                        Value::Array(Vec::new())
                    } else {
                        Value::Object(serde_json::Map::new())
                    };
                }
                set_at_path(&mut arr[idx], rest, value);
            }
        }
        _ => {}
    }
}

fn insert_at_path(node: &mut Value, array_path: &[Value], insert_index: usize, value: Value) {
    if array_path.is_empty() {
        return;
    }

    if array_path.len() == 1 {
        match &array_path[0] {
            Value::String(k) => {
                if BLOCKED_KEYS.contains(&k.as_str()) {
                    return;
                }
                if let Some(arr) = node
                    .get_mut(k.as_str())
                    .and_then(|v| v.as_array_mut())
                {
                    let items: Vec<Value> = match value {
                        Value::Array(v) => v,
                        other => vec![other],
                    };
                    let idx = insert_index.min(arr.len());
                    for (i, item) in items.into_iter().enumerate() {
                        arr.insert(idx + i, item);
                    }
                }
            }
            _ => {}
        }
        return;
    }

    let key = array_path[0].clone();
    let rest = &array_path[1..];

    match key {
        Value::String(k) => {
            if BLOCKED_KEYS.contains(&k.as_str()) {
                return;
            }
            if let Some(child) = node.get_mut(k.as_str()) {
                if !child.is_null() {
                    insert_at_path(child, rest, insert_index, value);
                }
            }
        }
        Value::Number(n) => {
            let idx = n.as_u64().unwrap_or(0) as usize;
            if let Some(arr) = node.as_array_mut() {
                if idx < arr.len() {
                    insert_at_path(&mut arr[idx], rest, insert_index, value);
                }
            }
        }
        _ => {}
    }
}

// ──────────────────────────────────────────────
// Message building
// ──────────────────────────────────────────────

fn build_messages(requests: &[Value]) -> Vec<ChatMessage> {
    let mut msgs: Vec<ChatMessage> = Vec::new();

    for req in requests {
        let has_user_text = req
            .get("message")
            .and_then(|m| m.get("text"))
            .and_then(|v| v.as_str())
            .map(|s| !s.trim().is_empty())
            .unwrap_or(false);

        let response_items = req
            .get("response")
            .and_then(|v| v.as_array())
            .cloned()
            .unwrap_or_default();

        if !has_user_text && response_items.is_empty() {
            continue;
        }

        let (text, tool_calls) = extract_text_and_tools(&response_items);
        let model_id = req
            .get("result")
            .and_then(|res| res.get("metadata"))
            .and_then(|m| m.get("modelId"))
            .and_then(|v| v.as_str())
            .or_else(|| req.get("modelId").and_then(|v| v.as_str()))
            .map(|s| s.to_string());

        let timestamp = req.get("timestamp").and_then(|v| v.as_i64());

        if has_user_text {
            let user_text = req
                .get("message")
                .and_then(|m| m.get("text"))
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            msgs.push(ChatMessage {
                role: "user".to_string(),
                text: user_text,
                tool_calls: None,
                timestamp,
                model_id: None,
            });
        }

        msgs.push(ChatMessage {
            role: "assistant".to_string(),
            text,
            tool_calls: if tool_calls.is_empty() {
                None
            } else {
                Some(tool_calls)
            },
            timestamp,
            model_id,
        });
    }

    msgs
}

// ──────────────────────────────────────────────
// Response item extraction
// ──────────────────────────────────────────────

struct FenceState {
    inside_fence: bool,
    pending_file: String,
    pending_code: String,
}

impl FenceState {
    fn new() -> Self {
        FenceState {
            inside_fence: false,
            pending_file: String::new(),
            pending_code: String::new(),
        }
    }
}

fn ext_to_lang(ext: &str) -> &str {
    match ext {
        "rs" => "rust",
        "ts" | "tsx" => "typescript",
        "js" | "jsx" => "javascript",
        "py" => "python",
        "toml" => "toml",
        "json" => "json",
        "md" => "markdown",
        "sh" => "bash",
        "go" => "go",
        "cpp" => "cpp",
        "c" => "c",
        "java" => "java",
        "yaml" | "yml" => "yaml",
        other => other,
    }
}

/// Check if string matches /^(\n```\w*\n)+$/ and return number of fence markers
fn count_fence_markers(s: &str) -> Option<usize> {
    if s.is_empty() {
        return None;
    }
    let mut remaining = s;
    let mut count = 0;
    loop {
        if !remaining.starts_with('\n') {
            return None;
        }
        remaining = &remaining[1..];
        if !remaining.starts_with("```") {
            return None;
        }
        remaining = &remaining[3..];
        let word_end = remaining
            .find(|c: char| !c.is_alphanumeric() && c != '_')
            .unwrap_or(remaining.len());
        remaining = &remaining[word_end..];
        if !remaining.starts_with('\n') {
            return None;
        }
        remaining = &remaining[1..];
        count += 1;
        if remaining.is_empty() {
            return Some(count);
        }
    }
}

fn toggle_fence(state: FenceState) -> (FenceState, Option<String>) {
    if !state.inside_fence {
        return (
            FenceState {
                inside_fence: true,
                pending_file: String::new(),
                pending_code: String::new(),
            },
            None,
        );
    }
    if !state.pending_code.is_empty() {
        let ext = state.pending_file.rsplit('.').next().unwrap_or("");
        let lang = ext_to_lang(ext);
        let block = format!("\n\n```{}\n{}\n```\n\n", lang, state.pending_code);
        return (FenceState::new(), Some(block));
    }
    (FenceState::new(), None)
}

fn handle_inline_reference(obj: &serde_json::Map<String, Value>) -> Option<String> {
    let ref_obj = obj.get("inlineReference")?.as_object()?;
    if let Some(name) = ref_obj.get("name").and_then(|v| v.as_str()) {
        return Some(format!("`{}`", name));
    }
    let fs_path = ref_obj
        .get("fsPath")
        .and_then(|v| v.as_str())
        .or_else(|| ref_obj.get("path").and_then(|v| v.as_str()))?;
    let basename = fs_path.rsplit('/').next().unwrap_or(fs_path);
    if !basename.is_empty() {
        Some(format!("`{}`", basename))
    } else {
        None
    }
}

fn get_invocation_message(obj: &serde_json::Map<String, Value>) -> String {
    match obj.get("invocationMessage") {
        None => String::new(),
        Some(Value::String(s)) => s.clone(),
        Some(Value::Object(o)) => o
            .get("value")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string(),
        _ => String::new(),
    }
}

fn handle_tool_invocation(obj: &serde_json::Map<String, Value>) -> ToolCall {
    let tool_id = obj
        .get("toolId")
        .and_then(|v| v.as_str())
        .unwrap_or("tool")
        .to_string();

    let tsd = obj.get("toolSpecificData").and_then(|v| v.as_object());
    let is_terminal = tsd
        .and_then(|t| t.get("kind"))
        .and_then(|v| v.as_str())
        == Some("terminal");

    let arguments = if is_terminal {
        tsd.and_then(|t| t.get("commandLine"))
            .and_then(|v| v.as_object())
            .and_then(|cmd| {
                cmd.get("toolEdited")
                    .or_else(|| cmd.get("original"))
                    .and_then(|v| v.as_str())
            })
            .unwrap_or("")
            .to_string()
    } else {
        get_invocation_message(obj)
    };

    let output = if is_terminal {
        tsd.and_then(|t| t.get("terminalCommandOutput"))
            .and_then(|v| v.as_object())
            .and_then(|o| o.get("text"))
            .and_then(|v| v.as_str())
            .map(|s| s.to_string())
    } else {
        None
    };

    ToolCall {
        name: tool_id,
        arguments,
        output,
    }
}

fn extract_text_and_tools(items: &[Value]) -> (String, Vec<ToolCall>) {
    let mut text_parts: Vec<String> = Vec::new();
    let mut tool_calls: Vec<ToolCall> = Vec::new();
    let mut fence_state = FenceState::new();

    for item in items {
        let obj = match item.as_object() {
            Some(o) => o,
            None => continue,
        };

        let kind = obj.get("kind");
        let kind_is_null = kind.is_none() || kind == Some(&Value::Null);

        if kind_is_null {
            if let Some(Value::String(val)) = obj.get("value") {
                if let Some(fence_count) = count_fence_markers(val) {
                    for _ in 0..fence_count {
                        let old = std::mem::replace(&mut fence_state, FenceState::new());
                        let (new_state, block) = toggle_fence(old);
                        fence_state = new_state;
                        if let Some(b) = block {
                            text_parts.push(b);
                        }
                    }
                } else if !val.is_empty() {
                    text_parts.push(val.clone());
                }
            }
            continue;
        }

        let kind_str = match kind.and_then(|k| k.as_str()) {
            Some(s) => s,
            None => continue,
        };

        match kind_str {
            "inlineReference" => {
                if let Some(text) = handle_inline_reference(obj) {
                    text_parts.push(text);
                }
            }
            "codeblockUri" => {
                let file = obj
                    .get("uri")
                    .and_then(|v| v.as_object())
                    .and_then(|o| {
                        o.get("fsPath")
                            .or_else(|| o.get("path"))
                            .and_then(|v| v.as_str())
                    })
                    .unwrap_or("")
                    .to_string();
                fence_state.pending_file = file;
            }
            "textEditGroup" => {
                if let Some(code) = obj
                    .get("edits")
                    .and_then(|v| v.as_array())
                    .and_then(|outer| outer.first())
                    .and_then(|inner| inner.as_array())
                    .and_then(|inner| inner.first())
                    .and_then(|v| v.as_object())
                    .and_then(|o| o.get("text"))
                    .and_then(|v| v.as_str())
                {
                    fence_state.pending_code = code.to_string();
                }
            }
            "toolInvocationSerialized" => {
                tool_calls.push(handle_tool_invocation(obj));
            }
            _ => {} // skip mcpServersStarting, prepareToolInvocation, undoStop, thinking, etc.
        }
    }

    (text_parts.join(""), tool_calls)
}

#[cfg(test)]
#[path = "session_tests.rs"]
mod tests;

