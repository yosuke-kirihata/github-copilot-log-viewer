# 要求定義・機能仕様

## 背景と目的

VSCode の GitHub Copilot チャット履歴は `workspaceStorage/` 以下に `.json` / `.jsonl` 形式で保存されている。これらは機械可読なフォーマットで人間が直接読むには不便なため、デスクトップアプリとして閲覧できるビューワーを作る。Tauri v2（Rust + WebView）を使い、OS ネイティブのストレージパスを自動検出することでセットアップ不要で動作する。

## 対象データ

| ファイル | 形式 | 内容 |
|---------|------|------|
| `<ws>/workspace.json` | JSON | 元の VSCode ワークスペースパス |
| `<ws>/chatSessions/<uuid>.json` | JSON version 3 | チャットセッション（旧フォーマット） |
| `<ws>/chatSessions/<uuid>.jsonl` | JSONL diff-log | チャットセッション（新フォーマット） |
| `<ws>/chatEditingSessions/<uuid>/state.json` | JSON | ファイル編集タイムライン（将来対応） |

### JSONL フォーマットの仕様

各行は以下のいずれか：

- **kind:0** — 初期スナップショット `{ kind:0, v: { ...セッション全体 } }`
- **kind:1** — パスベース上書き更新 `{ kind:1, k: (string|number)[], v: 値 }`
- **kind:2** — 配列への挿入 `{ kind:2, k: (string|number)[], v: 値, i?: number }`

`k` はネストされたパス（例: `["requests", 0, "response"]`）、`v` は新しい値、`i` は挿入インデックス（省略時は末尾）。

### レスポンスアイテムの種類

| kind | 内容 | 処理 |
|------|------|------|
| null/undefined | アシスタントの Markdown テキスト（`value` フィールド） | テキストとして表示 |
| `"thinking"` | 内部推論テキスト | スキップ |
| `"toolInvocationSerialized"` | ツール呼び出し（ターミナル実行等）。`invocationMessage` は string または `{value: string}` オブジェクトの両形式が存在 | ツールコールとして表示 |
| `"inlineReference"` | インライン参照。シンボル参照（`name` フィールド）とファイル参照（`fsPath`/`path` フィールド）の2種類 | インラインコードとして表示 |
| `"codeblockUri"` | ファイル編集コードブロックのターゲットファイルパス（`uri.fsPath`） | フェンス内のファイル名として使用 |
| `"textEditGroup"` | AI がファイルに書き込んだコード内容（`edits[0][0].text`） | フェンス内のコードとして展開 |
| `"mcpServersStarting"` | メタデータ | スキップ |
| `"prepareToolInvocation"` | メタデータ | スキップ |
| `"undoStop"` | メタデータ | スキップ |

## 要求一覧

### 機能要求

| ID | 要求 | 優先度 | 状態 |
|----|------|--------|------|
| F-01 | ワークスペース一覧を表示する | 必須 | ✅ 完了 |
| F-02 | ワークスペースを元のプロジェクトパスで識別する | 必須 | ✅ 完了 |
| F-03 | セッション一覧をタイトル・日時・モデルで表示する | 必須 | ✅ 完了 |
| F-04 | `.json` 形式のセッションを閲覧できる | 必須 | ✅ 完了 |
| F-05 | `.jsonl` 形式のセッションを閲覧できる | 必須 | ✅ 完了 |
| F-06 | Copilot の応答を Markdown でレンダリングする | 必須 | ✅ 完了 |
| F-07 | ツール呼び出し（ターミナルコマンド等）の内容を表示する | 必須 | ✅ 完了 |
| F-08 | 左サイドバー + 右メインの 2 ペインレイアウト | 必須 | ✅ 完了 |
| F-09 | 空ワークスペースを折りたたみ表示する | 任意 | ✅ 完了 |
| F-10 | OS ネイティブのストレージパスを自動検出する | 必須 | ✅ 完了 |
| F-11 | 全文検索機能 | 任意 | ⬜ 未実装 |
| F-12 | ファイル編集セッションの差分表示 | 任意 | ⬜ 未実装 |
| F-13 | 統計ダッシュボード（モデル別使用回数等） | 任意 | ⬜ 未実装 |
| F-14 | セッションの Markdown エクスポート | 任意 | ⬜ 未実装 |

### 非機能要求

| ID | 要求 | 状態 |
|----|------|------|
| N-01 | ローカル環境で動作する（外部サービス不要） | ✅ 完了 |
| N-02 | `npm run tauri:dev` の一コマンドで起動できる | ✅ 完了 |
| N-03 | 大きなセッションファイル（数百リクエスト）でも表示できる | ✅ 完了 |
| N-04 | `.vscdb`（SQLite）ファイルは Phase 1 ではスキップ | ✅ 完了 |
| N-05 | ネイティブデスクトップアプリとして動作する（Tauri v2） | ✅ 完了 |

## アーキテクチャ

```
フロントエンド（React SPA / WebView）
  └── Tauri IPC invoke()
        └── Rust コマンドハンドラ（src-tauri/src/commands/）
              ├── list_workspaces()      → workspaceStorage/ を走査し WorkspaceInfo[] を返す
              ├── get_workspace_folder() → workspace.json からプロジェクトパスを取得
              ├── list_sessions(ws_id)   → chatSessions/ を走査し ChatSession[] を返す
              ├── get_session(ws_id, session_id)  → .jsonl 優先で 1 件解析して返す
              └── get_storage_dir()      → 現在のストレージパスを返す

Rust バックエンド（src-tauri/src/）
  ├── lib.rs
  │     ├── AppState { storage_dir: Mutex<String> }
  │     └── OS 別デフォルトパス自動検出（macOS / Linux / Windows）
  └── commands/
        ├── workspace.rs
        │     ├── list_workspaces()   — workspace.json・セッション数・最終更新日を集計
        │     ├── get_workspace_folder() — URL デコード・パス正規化
        │     └── is_safe_id()        — 英数字・ハイフン・アンダースコアのみ許可
        └── session.rs
              ├── parse_json_session()   — JSON version 3 → ChatSession
              ├── parse_jsonl_session()  — diff-log マージ → ChatSession
              │     set_at_path()  (kind:1) パスベース上書き
              │     insert_at_path() (kind:2) 配列挿入
              └── extract_text_and_tools()
                    フェンスステートマシン: \n```\n ... codeblockUri + textEditGroup ... \n```\n

React フロントエンド（src/）
  ├── main.tsx               — HashRouter（Tauri カスタムプロトコル対応）
  ├── App.tsx                — ルート定義
  ├── services/
  │     ├── workspace.ts    — invoke("list_workspaces") / invoke("get_workspace_folder")
  │     └── session.ts      — invoke("list_sessions") / invoke("get_session")
  └── features/
        ├── workspaces/WorkspacesPage.tsx  — ワークスペース一覧カード
        ├── workspace/WorkspacePage.tsx    — セッション一覧（サイドバー + Outlet）
        ├── sessions/SessionsSidebar.tsx   — セッション一覧サイドバー
        └── chat/ChatPage.tsx              — チャット閲覧（Markdown + ツールコール）
```

## セキュリティ対策

| 対策 | 実装箇所 | 内容 |
|------|---------|------|
| ID 検証 | `src-tauri/src/commands/workspace.rs` `is_safe_id()` | ws_id / session_id を英数字・ハイフン・アンダースコアのみ許可。不正値はエラーを返す |
| パストラバーサル防止 | `src-tauri/src/commands/session.rs` / `workspace.rs` | `storage_dir` 配下のパスのみ読み取りを許可 |
| プロトタイプ汚染防止 | `src-tauri/src/commands/session.rs` `BLOCKED_KEYS` | `__proto__`, `constructor`, `prototype` キーを含むパッチを拒否 |
| XSS 防止 | `src/shared/markdown.ts` `md()` | 入力テキストを最初に HTML エスケープ（`&`, `<`, `>`）。リンク URL は `http(s)://` スキームのみ許可し、`javascript:` / `data:` を `#` に置換 |
| ファイルサイズ制限 | `src-tauri/src/commands/session.rs` | ファイル読み取りを 50MB に制限 |
| 配列インデックス上限 | `src-tauri/src/commands/session.rs` `MAX_ARRAY_INDEX` | JSONL パッチの配列インデックスを 100,000 に制限（DoS 対策） |

## テスト構成

### フロントエンド（Vitest）

```bash
npm test
```

| テストファイル | 対象モジュール | テスト数 |
|--------------|--------------|---------|
| `src/shared/markdown.test.ts` | `shared/markdown.ts` の `md()` 関数 | 15 |
| `src/features/sessions/parsers/jsonl.test.ts` | `applyPatch()` / `applyInsert()` | 16 |
| `src/features/sessions/parsers/response.test.ts` | `extractTextAndTools()` | 17 |

### バックエンド（cargo test）

```bash
cd src-tauri && cargo test
```

| テストファイル | 対象モジュール | テスト数 |
|--------------|--------------|---------|
| `src-tauri/src/commands/session_tests.rs` | `is_safe_id` / `set_at_path` / `insert_at_path` / `count_fence_markers` / `extract_text_and_tools` / `parse_json_session` / `parse_jsonl_session` | 43 |

## 実装フェーズ

### Phase 1: 基盤・コア機能（✅ 完了）

- [x] Bun + Hono + TypeScript プロジェクト初期化
- [x] 型定義（`src/shared/types.ts`）
- [x] `.json` / `.jsonl` パーサー
- [x] ワークスペース走査・セッション一覧・チャット閲覧
- [x] Markdown レンダリング + ツールコール表示

### Phase 1.5: UI/UX リデザイン（✅ 完了）

- [x] 2 ペインレイアウト（左サイドバー + 右チャットエリア）
- [x] ライトテーマ（白・グレー基調）
- [x] 空ワークスペース折りたたみ
- [x] フィーチャーベースのディレクトリ構成

### Phase 1.6: 品質向上（✅ 完了）

- [x] セキュリティ対策（パストラバーサル・XSS・プロトタイプ汚染防止）
- [x] ユニットテスト追加（bun test）
- [x] inlineReference・codeblockUri + textEditGroup 対応

### Phase 2: Tauri デスクトップアプリ移行（✅ 完了）

- [x] Tauri v2 プロジェクト初期化（`src-tauri/`）
- [x] Rust バックエンド実装（ワークスペース・セッション解析）
- [x] React 18 + React Router v6 + Vite フロントエンド
- [x] Tauri IPC コマンド（`list_workspaces` / `list_sessions` / `get_session`）
- [x] OS 別ストレージパス自動検出（macOS / Linux / Windows）
- [x] bun:test → Vitest 移行
- [x] Rust ユニットテスト追加（43 テスト）
- [x] セキュリティ強化（配列インデックス上限 `MAX_ARRAY_INDEX`）
- [x] テストファイル分離（`session_tests.rs`）

### Phase 3: 検索・フィルタリング（⬜ 未実装）

- [ ] 全文検索（全セッション横断）
- [ ] 日付・モデルでフィルタリング

## 既知の制限事項

- `thinking` フィールドが暗号化されているセッションでは内部推論は表示不可
- `chatEditingSessions/` のファイル編集履歴は未対応
- `state.vscdb`（SQLite）に追加データがある可能性があるが未調査
- `src/features/sessions/parsers/jsonl.ts` 等の旧 Hono SSR ファイルは tsconfig.json の exclude リストに残存（削除候補）
