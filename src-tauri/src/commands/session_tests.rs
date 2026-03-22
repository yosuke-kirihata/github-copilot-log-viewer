use super::*;
use serde_json::json;

// ── is_safe_id ────────────────────────────

#[test]
fn safe_id_accepts_alphanumeric_and_separators() {
    assert!(is_safe_id("abc123"));
    assert!(is_safe_id("abc-def_123"));
    assert!(is_safe_id("A1B2C3"));
}

#[test]
fn safe_id_rejects_empty_and_traversal() {
    assert!(!is_safe_id(""));
    assert!(!is_safe_id("../etc/passwd"));
    assert!(!is_safe_id("abc/def"));
    assert!(!is_safe_id("abc def"));
    assert!(!is_safe_id("abc\0def"));
}

// ── set_at_path ───────────────────────────

#[test]
fn set_at_path_simple_key() {
    let mut state = json!({});
    set_at_path(&mut state, &[json!("title")], json!("hello"));
    assert_eq!(state["title"], json!("hello"));
}

#[test]
fn set_at_path_nested_object() {
    let mut state = json!({});
    set_at_path(&mut state, &[json!("a"), json!("b"), json!("c")], json!(42));
    assert_eq!(state["a"]["b"]["c"], json!(42));
}

#[test]
fn set_at_path_creates_array_for_numeric_key() {
    let mut state = json!({});
    set_at_path(&mut state, &[json!("requests"), json!(0), json!("text")], json!("hello"));
    assert!(state["requests"].is_array());
    assert_eq!(state["requests"][0]["text"], json!("hello"));
}

#[test]
fn set_at_path_empty_path_is_noop() {
    let mut state = json!({"x": 1});
    set_at_path(&mut state, &[], json!("ignored"));
    assert_eq!(state["x"], json!(1));
}

#[test]
fn set_at_path_overwrites_existing_value() {
    let mut state = json!({"title": "old"});
    set_at_path(&mut state, &[json!("title")], json!("new"));
    assert_eq!(state["title"], json!("new"));
}

#[test]
fn set_at_path_blocks_proto_key() {
    let mut state = json!({});
    set_at_path(&mut state, &[json!("__proto__"), json!("polluted")], json!(true));
    assert!(state.get("__proto__").map_or(true, |v| !v.is_object() || v["polluted"].is_null()));
}

#[test]
fn set_at_path_blocks_intermediate_proto_key() {
    let mut state = json!({});
    set_at_path(&mut state, &[json!("a"), json!("__proto__"), json!("polluted")], json!(true));
    let a = state.get("a");
    let polluted = a
        .and_then(|v| v.get("__proto__"))
        .and_then(|v| v.get("polluted"));
    assert!(polluted.is_none());
}

// ── insert_at_path ────────────────────────

#[test]
fn insert_at_path_appends_to_end() {
    let mut state = json!({"items": ["a", "b"]});
    insert_at_path(&mut state, &[json!("items")], usize::MAX, json!("c"));
    assert_eq!(state["items"], json!(["a", "b", "c"]));
}

#[test]
fn insert_at_path_prepends() {
    let mut state = json!({"items": ["a", "b", "c"]});
    insert_at_path(&mut state, &[json!("items")], 0, json!("x"));
    assert_eq!(state["items"], json!(["x", "a", "b", "c"]));
}

#[test]
fn insert_at_path_middle() {
    let mut state = json!({"items": ["a", "b", "c"]});
    insert_at_path(&mut state, &[json!("items")], 1, json!("x"));
    assert_eq!(state["items"], json!(["a", "x", "b", "c"]));
}

#[test]
fn insert_at_path_nested_array() {
    let mut state = json!({"requests": [{"response": ["r0", "r1"]}]});
    insert_at_path(
        &mut state,
        &[json!("requests"), json!(0), json!("response")],
        1,
        json!("inserted"),
    );
    assert_eq!(state["requests"][0]["response"], json!(["r0", "inserted", "r1"]));
}

#[test]
fn set_and_insert_behave_differently() {
    // kind:1 (set) — 上書き: ["a", "x", "c"]
    let mut state_set = json!({"items": ["a", "b", "c"]});
    set_at_path(&mut state_set, &[json!("items"), json!(1)], json!("x"));
    assert_eq!(state_set["items"], json!(["a", "x", "c"]));

    // kind:2 (insert) — 挿入: ["a", "x", "b", "c"]
    let mut state_ins = json!({"items": ["a", "b", "c"]});
    insert_at_path(&mut state_ins, &[json!("items")], 1, json!("x"));
    assert_eq!(state_ins["items"], json!(["a", "x", "b", "c"]));
}

#[test]
fn insert_at_path_spreads_array_value() {
    let mut state = json!({"requests": []});
    insert_at_path(&mut state, &[json!("requests")], usize::MAX, json!([{"id": "req1"}]));
    assert_eq!(state["requests"], json!([{"id": "req1"}]));
    insert_at_path(&mut state, &[json!("requests")], usize::MAX, json!([{"id": "req2"}]));
    assert_eq!(state["requests"], json!([{"id": "req1"}, {"id": "req2"}]));
}

#[test]
fn insert_at_path_blocks_proto_key() {
    let mut state = json!({});
    insert_at_path(&mut state, &[json!("__proto__")], 0, json!({"polluted": true}));
    assert!(state.get("__proto__").is_none());
}

// ── count_fence_markers ───────────────────

#[test]
fn count_fence_markers_single() {
    assert_eq!(count_fence_markers("\n```\n"), Some(1));
}

#[test]
fn count_fence_markers_with_lang() {
    assert_eq!(count_fence_markers("\n```typescript\n"), Some(1));
    assert_eq!(count_fence_markers("\n```rust\n"), Some(1));
}

#[test]
fn count_fence_markers_double() {
    assert_eq!(count_fence_markers("\n```\n\n```\n"), Some(2));
}

#[test]
fn count_fence_markers_triple() {
    assert_eq!(count_fence_markers("\n```\n\n```\n\n```\n"), Some(3));
}

#[test]
fn count_fence_markers_rejects_non_fence() {
    assert_eq!(count_fence_markers(""), None);
    assert_eq!(count_fence_markers("hello"), None);
    assert_eq!(count_fence_markers("```"), None);
    assert_eq!(count_fence_markers("\n``\n"), None);
}

// ── extract_text_and_tools ────────────────

#[test]
fn extract_empty_items() {
    let (text, tools) = extract_text_and_tools(&[]);
    assert_eq!(text, "");
    assert!(tools.is_empty());
}

#[test]
fn extract_plain_text_items() {
    let items = vec![
        json!({"kind": null, "value": "hello"}),
        json!({"kind": null, "value": " world"}),
    ];
    let (text, tools) = extract_text_and_tools(&items);
    assert_eq!(text, "hello world");
    assert!(tools.is_empty());
}

#[test]
fn extract_empty_value_is_skipped() {
    let items = vec![
        json!({"kind": null, "value": ""}),
        json!({"kind": null, "value": "foo"}),
    ];
    let (text, _) = extract_text_and_tools(&items);
    assert_eq!(text, "foo");
}

#[test]
fn extract_tool_invocation_serialized() {
    let items = vec![json!({
        "kind": "toolInvocationSerialized",
        "toolId": "file_read",
        "invocationMessage": "reading file.ts"
    })];
    let (_, tools) = extract_text_and_tools(&items);
    assert_eq!(tools.len(), 1);
    assert_eq!(tools[0].name, "file_read");
    assert_eq!(tools[0].arguments, "reading file.ts");
    assert!(tools[0].output.is_none());
}

#[test]
fn extract_invocation_message_as_object() {
    let items = vec![json!({
        "kind": "toolInvocationSerialized",
        "toolId": "copilot_readFile",
        "invocationMessage": {"value": "platformio.ini を読み取っています"}
    })];
    let (_, tools) = extract_text_and_tools(&items);
    assert_eq!(tools[0].arguments, "platformio.ini を読み取っています");
}

#[test]
fn extract_terminal_tool_with_output() {
    let items = vec![json!({
        "kind": "toolInvocationSerialized",
        "toolId": "terminal",
        "toolSpecificData": {
            "kind": "terminal",
            "commandLine": {"original": "ls -la", "toolEdited": "ls -la"},
            "terminalCommandOutput": {"text": "file1.ts\nfile2.ts"}
        }
    })];
    let (_, tools) = extract_text_and_tools(&items);
    assert_eq!(tools[0].arguments, "ls -la");
    assert_eq!(tools[0].output.as_deref(), Some("file1.ts\nfile2.ts"));
}

#[test]
fn extract_tool_id_falls_back_to_tool() {
    let items = vec![json!({"kind": "toolInvocationSerialized"})];
    let (_, tools) = extract_text_and_tools(&items);
    assert_eq!(tools[0].name, "tool");
}

#[test]
fn extract_metadata_kinds_are_skipped() {
    let items = vec![
        json!({"kind": "thinking", "value": "internal thought"}),
        json!({"kind": "mcpServersStarting"}),
        json!({"kind": "prepareToolInvocation"}),
        json!({"kind": null, "value": "actual text"}),
    ];
    let (text, tools) = extract_text_and_tools(&items);
    assert_eq!(text, "actual text");
    assert!(tools.is_empty());
}

#[test]
fn extract_inline_reference_name() {
    let items = vec![
        json!({"kind": null, "value": "はい、"}),
        json!({"kind": "inlineReference", "inlineReference": {"name": "esp_hal"}}),
        json!({"kind": null, "value": "があります。"}),
    ];
    let (text, _) = extract_text_and_tools(&items);
    assert_eq!(text, "はい、`esp_hal`があります。");
}

#[test]
fn extract_inline_reference_fspath() {
    let items = vec![
        json!({"kind": null, "value": "1. **"}),
        json!({"kind": "inlineReference", "inlineReference": {
            "fsPath": "/path/to/project/Cargo.toml"
        }}),
        json!({"kind": null, "value": "**: 変更"}),
    ];
    let (text, _) = extract_text_and_tools(&items);
    assert_eq!(text, "1. **`Cargo.toml`**: 変更");
}

#[test]
fn extract_codeblock_uri_and_text_edit_group() {
    let items = vec![
        json!({"kind": null, "value": "実装します。"}),
        json!({"kind": null, "value": "\n```\n"}),
        json!({"kind": "undoStop", "id": "xxx"}),
        json!({"kind": "codeblockUri", "uri": {"fsPath": "/path/to/main.rs"}}),
        json!({"kind": "textEditGroup", "uri": {}, "edits": [[{"text": "fn main() {}\n", "range": {}}]]}),
        json!({"kind": null, "value": "\n```\n"}),
    ];
    let (text, _) = extract_text_and_tools(&items);
    assert!(text.contains("```rust"), "expected rust block, got: {text}");
    assert!(text.contains("fn main() {}"));
    assert!(text.contains("実装します。"));
}

#[test]
fn extract_no_codeblock_without_text_edit_group() {
    let items = vec![
        json!({"kind": null, "value": "テキスト"}),
        json!({"kind": null, "value": "\n```\n"}),
        json!({"kind": null, "value": "\n```\n"}),
    ];
    let (text, _) = extract_text_and_tools(&items);
    assert!(!text.contains("```"), "no code block expected, got: {text}");
    assert_eq!(text, "テキスト");
}

// ── parse_json_session ────────────────────

#[test]
fn parse_json_session_basic() {
    let content = r#"{
        "version": 3,
        "requests": [{
            "requestId": "r1",
            "timestamp": 1700000000000,
            "message": {"text": "Hello world"},
            "modelId": "gpt-4",
            "response": [{"value": "Hi there"}]
        }]
    }"#;
    let session = parse_json_session(content, "sess1", "ws1").unwrap();
    assert_eq!(session.id, "sess1");
    assert_eq!(session.workspace_id, "ws1");
    assert_eq!(session.title, "Hello world");
    assert_eq!(session.created_at, Some(1700000000000));
    assert_eq!(session.source, "json");
    assert_eq!(session.messages.len(), 2);
    assert_eq!(session.messages[0].role, "user");
    assert_eq!(session.messages[0].text, "Hello world");
    assert_eq!(session.messages[1].role, "assistant");
    assert_eq!(session.messages[1].text, "Hi there");
}

#[test]
fn parse_json_session_empty_user_text_skipped() {
    let content = r#"{
        "version": 3,
        "requests": [{
            "requestId": "r1",
            "message": {"text": "   "},
            "response": [{"value": "response"}]
        }]
    }"#;
    let session = parse_json_session(content, "sess1", "ws1").unwrap();
    assert_eq!(session.messages.len(), 1);
    assert_eq!(session.messages[0].role, "assistant");
}

#[test]
fn parse_json_session_title_truncated_to_60_chars() {
    let long_title = "a".repeat(100);
    let content = format!(
        r#"{{"version":3,"requests":[{{"requestId":"r1","message":{{"text":"{long_title}"}},"response":[]}}]}}"#
    );
    let session = parse_json_session(&content, "s", "w").unwrap();
    assert_eq!(session.title.chars().count(), 60);
}

#[test]
fn parse_json_session_no_requests_gives_default_title() {
    let content = r#"{"version": 3, "requests": []}"#;
    let session = parse_json_session(content, "s", "w").unwrap();
    assert_eq!(session.title, "(no title)");
    assert!(session.messages.is_empty());
}

// ── parse_jsonl_session ───────────────────

#[test]
fn parse_jsonl_session_kind0_snapshot() {
    let line = r#"{"kind":0,"v":{"version":3,"creationDate":1700000000000,"requests":[{"requestId":"r1","message":{"text":"Hi"},"response":[{"value":"Hello"}]}]}}"#;
    let session = parse_jsonl_session(line, "sess1", "ws1").unwrap();
    assert_eq!(session.created_at, Some(1700000000000));
    assert_eq!(session.source, "jsonl");
    assert_eq!(session.messages[0].text, "Hi");
    assert_eq!(session.messages[1].text, "Hello");
}

#[test]
fn parse_jsonl_session_kind1_patch_applied() {
    let line0 = r#"{"kind":0,"v":{"requests":[{"message":{"text":"original"},"response":[{"value":"resp"}]}]}}"#;
    let line1 = r#"{"kind":1,"k":["requests",0,"message","text"],"v":"patched"}"#;
    let content = format!("{line0}\n{line1}\n");
    let session = parse_jsonl_session(&content, "s", "w").unwrap();
    assert_eq!(session.messages[0].text, "patched");
}

#[test]
fn parse_jsonl_session_kind2_insert_applied() {
    let line0 = r#"{"kind":0,"v":{"requests":[]}}"#;
    let line2 = r#"{"kind":2,"k":["requests"],"v":[{"message":{"text":"inserted"},"response":[{"value":"ok"}]}]}"#;
    let content = format!("{line0}\n{line2}\n");
    let session = parse_jsonl_session(&content, "s", "w").unwrap();
    assert!(!session.messages.is_empty());
    assert_eq!(session.messages[0].text, "inserted");
}

#[test]
fn parse_jsonl_session_custom_title_takes_priority() {
    let line = r#"{"kind":0,"v":{"customTitle":"My Chat","requests":[{"message":{"text":"first msg"},"response":[]}]}}"#;
    let session = parse_jsonl_session(line, "s", "w").unwrap();
    assert_eq!(session.title, "My Chat");
}

#[test]
fn parse_jsonl_session_skips_malformed_lines() {
    let content = "not json\n{\"kind\":0,\"v\":{\"requests\":[]}}\n{broken\n";
    let result = parse_jsonl_session(content, "s", "w");
    assert!(result.is_ok());
}

#[test]
fn parse_jsonl_session_model_id_from_input_state() {
    let line = r#"{"kind":0,"v":{"inputState":{"selectedModel":{"identifier":"claude-3-5-sonnet"}},"requests":[]}}"#;
    let session = parse_jsonl_session(line, "s", "w").unwrap();
    assert_eq!(session.model_id, "claude-3-5-sonnet");
}
