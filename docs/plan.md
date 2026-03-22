# 要求定義・機能仕様

## 背景と目的

VSCode の GitHub Copilot チャット履歴は `workspaceStorage/` 以下に `.json` / `.jsonl` 形式で保存されている。これらは機械可読なフォーマットで人間が直接読むには不便なため、ブラウザで閲覧できるビューワーを作る。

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
| F-10 | 全文検索機能 | 任意 | ⬜ 未実装 |
| F-11 | ファイル編集セッションの差分表示 | 任意 | ⬜ 未実装 |
| F-12 | 統計ダッシュボード（モデル別使用回数等） | 任意 | ⬜ 未実装 |
| F-13 | セッションの Markdown エクスポート | 任意 | ⬜ 未実装 |

### 非機能要求

| ID | 要求 | 状態 |
|----|------|------|
| N-01 | ローカル環境で動作する（外部サービス不要） | ✅ 完了 |
| N-02 | `bun run dev` の一コマンドで起動できる | ✅ 完了 |
| N-03 | 大きなセッションファイル（数百リクエスト）でも表示できる | ✅ 完了 |
| N-04 | `.vscdb`（SQLite）ファイルは Phase 1 ではスキップ | ✅ 完了 |
| N-05 | クライアントサイド JS なし（サーバーサイドレンダリングのみ） | ✅ 完了 |

## アーキテクチャ

```
Browser
  └── HTTP GET
        └── Hono Router (src/server.tsx)
              ├── GET /                              → WorkspacesPage（CenteredLayout）
              ├── GET /workspace/:id                 → SessionSelectPrompt（SplitLayout）
              └── GET /workspace/:wsId/session/:sid  → ChatPage（SplitLayout）
                    ↑ listSessions + getSession を並列取得

Scanners
  ├── features/workspaces/scanner.ts
  │     └── listWorkspaces()  → workspaceStorage/ を走査し WorkspaceInfo[] を返す
  │           ソート: 最新セッション日時の降順。日時なしは末尾にフォルダ名でソート
  └── features/sessions/scanner.ts
        ├── listSessions(wsId)  → chatSessions/ を走査し ChatSession[] を返す
        │     ソート: createdAt 降順
        └── getSession(wsId, sessionId)  → .jsonl 優先で 1 件読み込み

Parsers (features/sessions/parsers/)
  ├── json.ts     → RawJsonSession → ChatSession
  ├── jsonl.ts    → diff-log 行を state にマージ → ChatSession
  │     applyPatch()  (kind:1) 上書き、applyInsert() (kind:2) 配列挿入
  └── response.ts → レスポンスアイテムからテキスト・ツールコールを抽出
        フェンスステートマシン: \n```\n ... codeblockUri + textEditGroup ... \n```\n パターン処理

UI Components
  ├── shared/layout.tsx
  │     ├── Layout           — html/body/nav 全画面ベース
  │     ├── CenteredLayout   — ワークスペース一覧用（中央揃え・スクロール）
  │     └── SplitLayout      — セッション閲覧用（左サイドバー + 右メイン）
  ├── shared/icons.tsx       — インライン SVG アイコン群
  ├── shared/markdown.ts     — Markdown → HTML 変換（md() 関数）
  ├── shared/utils.ts        — 共通ユーティリティ（formatDate, shortModel）
  ├── features/workspaces/view.tsx   — ワークスペース一覧カード
  ├── features/sessions/sidebar.tsx  — セッション一覧サイドバー
  └── features/chat/view.tsx
        ├── ChatPage           — SplitLayout + SessionsSidebar + メッセージ一覧
        └── SessionSelectPrompt — セッション未選択時の空状態
```

## 環境変数

| 変数 | デフォルト | 説明 |
|------|-----------|------|
| `STORAGE_DIR` | `<プロジェクトルート>/workspaceStorage` | セッションデータの読み取り元ディレクトリ |
| `PORT` | `3000` | サーバーの待受ポート番号 |

## セキュリティ対策

| 対策 | 実装箇所 | 内容 |
|------|---------|------|
| URL パラメータ検証 | `src/server.tsx` `isSafeId()` | `:id` / `:wsId` / `:sid` を英数字・ハイフン・アンダースコアのみ許可。不正値は 400 を返す |
| パストラバーサル防止 | `src/features/sessions/scanner.ts` `assertWithinStorage()` | 解決後のパスが `STORAGE_DIR` 配下に収まっているか検証 |
| プロトタイプ汚染防止 | `src/features/sessions/parsers/jsonl.ts` `BLOCKED_KEYS` | `__proto__`, `constructor`, `prototype` キーを含むパッチを拒否 |
| XSS 防止 | `src/shared/markdown.ts` `md()` | 入力テキストを最初に HTML エスケープ（`&`, `<`, `>`）。リンク URL は `http(s)://` スキームのみ許可し、`javascript:` / `data:` を `#` に置換 |
| ファイルサイズ制限 | `src/features/sessions/parsers/jsonl.ts` | JSONL ファイルの読み取りを 50MB に制限 |

## テスト構成

テストランナー: `bun test`（`bun:test` 組み込みモジュール）

| テストファイル | 対象モジュール | テスト数 |
|--------------|--------------|---------|
| `src/shared/markdown.test.ts` | `shared/markdown.ts` の `md()` 関数 | 15 |
| `src/features/sessions/parsers/jsonl.test.ts` | `applyPatch()` / `applyInsert()` | 16 |
| `src/features/sessions/parsers/response.test.ts` | `extractTextAndTools()` | 17 |

```bash
# テスト実行
bun test
```

## 実装フェーズ

### Phase 1: 基盤・コア機能（✅ 完了）

- [x] Bun + Hono プロジェクト初期化
- [x] TypeScript 型定義（`src/shared/types.ts`）
- [x] `.json` パーサー
- [x] `.jsonl` パーサー（path-based diff-log マージ）
- [x] ワークスペース走査
- [x] ワークスペース一覧ページ
- [x] セッション一覧ページ
- [x] チャット閲覧ページ（Markdown + ツールコール）
- [x] レスポンスアイテム共通抽出ロジック

### Phase 1.5: UI/UX リデザイン（✅ 完了）

- [x] 2 ペインレイアウト（左サイドバー + 右チャットエリア）
- [x] ライトテーマ（白・グレー基調）
- [x] 空ワークスペースを `<details>` で折りたたみ
- [x] セッションアイテムに区切り線・アクティブハイライト
- [x] インライン SVG アイコン（ナビ・フォルダ・ツール・矢印）
- [x] Markdown スタイル改善（行間・引用・コードブロック）
- [x] フィーチャーベースのディレクトリ構成（`src/features/`）

### Phase 1.6: 品質向上（✅ 完了）

- [x] セキュリティ対策（パストラバーサル・XSS・プロトタイプ汚染防止）
- [x] Markdown パーサーを `shared/markdown.ts` に分離
- [x] 共通ユーティリティを `shared/utils.ts` に集約
- [x] ユニットテスト追加（bun test）
- [x] `invocationMessage` オブジェクト形式対応（`[object Object]` 修正）
- [x] `inlineReference` ファイル参照・シンボル参照の両対応
- [x] コードブロック（codeblockUri + textEditGroup）の展開表示
- [x] JSONL kind:2 配列挿入の正確な処理（`applyInsert()`）

### Phase 2: 検索・フィルタリング（⬜ 未実装）

- [ ] 全文検索（全セッション横断）
- [ ] 日付・モデルでフィルタリング

## 既知の制限事項

- `thinking` フィールドが暗号化されているセッションでは内部推論は表示不可
- `chatEditingSessions/` のファイル編集履歴は未対応
- `state.vscdb`（SQLite）に追加データがある可能性があるが未調査
- クライアントサイド JS なしのため、サイドバーのスクロール位置はページ遷移ごとにリセットされる
- `src/features/sessions/view.tsx` — 旧セッション一覧ページ（現在未使用）。削除候補
