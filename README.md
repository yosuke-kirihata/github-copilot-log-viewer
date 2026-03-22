# Copilot Logs Viewer

VSCode の GitHub Copilot チャットセッション履歴をブラウザで閲覧するローカル Web アプリ。

## 概要

VSCode が `workspaceStorage/` に保存したチャットセッションファイル (`.json` / `.jsonl`) を解析し、2ペインレイアウトでワークスペース別・セッション別に会話内容を閲覧できる。

## 機能

- **ワークスペース一覧** — アクティブなプロジェクトをカード表示、空ワークスペースは折りたたみ
- **セッションサイドバー** — 左ペインにセッション一覧（タイトル・日時・使用モデル）
- **チャット閲覧** — 右ペインに選択したセッションのメッセージをフルWidth表示
- **Markdown レンダリング** — 見出し・コードブロック・リスト・引用をライトテーマで表示
- **ツール呼び出し表示** — ターミナルコマンド・ファイル操作等を折りたたみ表示
- `.json` / `.jsonl` 両フォーマット対応（`.jsonl` 優先）

## 技術スタック

| 項目 | 内容 |
|------|------|
| Runtime | Bun |
| Server | Hono |
| UI | Hono JSX + Tailwind CSS (CDN) |
| アイコン | インライン SVG（Heroicons / Lucide ベース） |
| 言語 | TypeScript |

## 起動方法

```bash
# Bun がない場合は先にインストール
curl -fsSL https://bun.sh/install | bash

# 依存パッケージのインストール
bun install

# 開発サーバー起動（ファイル変更時に自動再起動）
bun run dev

# 本番起動
bun run start
```

ブラウザで http://localhost:3000 を開く。

## データソース

`workspaceStorage/` は VSCode の実データディレクトリからコピーして使用する：

```bash
# macOS の場合（VSCode を閉じた状態で実行）
cp -r ~/Library/Application\ Support/Code/User/workspaceStorage ./workspaceStorage
```

## ディレクトリ構成

```
.
├── src/
│   ├── server.tsx                        # Hono サーバー・ルーティング（3ルート）
│   ├── shared/
│   │   ├── types.ts                      # 共通型定義（ChatMessage, ToolCall, ChatSession）
│   │   ├── layout.tsx                    # Layout / CenteredLayout / SplitLayout
│   │   ├── icons.tsx                     # インライン SVG アイコンコンポーネント
│   │   ├── markdown.ts                   # Markdown → HTML 変換（md() 関数）
│   │   ├── markdown.test.ts              # markdown.ts のユニットテスト
│   │   └── utils.ts                      # 共通ユーティリティ（formatDate, shortModel）
│   └── features/
│       ├── workspaces/
│       │   ├── scanner.ts                # workspaceStorage/ 走査
│       │   ├── types.ts                  # WorkspaceInfo 型
│       │   └── view.tsx                  # ワークスペース一覧ページ
│       ├── sessions/
│       │   ├── scanner.ts                # セッション一覧・取得
│       │   ├── types.ts                  # ローフォーマット型（RawJsonSession 等）
│       │   ├── sidebar.tsx               # セッション一覧サイドバーコンポーネント
│       │   ├── view.tsx                  # （未使用・旧セッション一覧ページ）
│       │   └── parsers/
│       │       ├── json.ts               # .json (version 3) パーサー
│       │       ├── jsonl.ts              # .jsonl (diff-log) パーサー
│       │       ├── jsonl.test.ts         # jsonl.ts のユニットテスト
│       │       ├── response.ts           # レスポンスアイテム共通抽出ロジック
│       │       └── response.test.ts      # response.ts のユニットテスト
│       └── chat/
│           └── view.tsx                  # チャット閲覧ページ + 空状態プロンプト
├── workspaceStorage/                     # VSCode から取得したセッションデータ
├── docs/
│   └── plan.md                           # 要求定義・機能仕様・アーキテクチャ
├── package.json
└── tsconfig.json
```
