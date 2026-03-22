# GitHub Copilot Logs Viewer

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](./LICENSE)

VSCode の GitHub Copilot チャットセッション履歴を閲覧するデスクトップアプリ。

## 概要

VSCode が `workspaceStorage/` に保存したチャットセッションファイル (`.json` / `.jsonl`) を解析し、2ペインレイアウトでワークスペース別・セッション別に会話内容を閲覧できる。Tauri v2（Rust バックエンド + WebView フロントエンド）で動作するネイティブデスクトップアプリ。

## 機能

- **ワークスペース一覧** — アクティブなプロジェクトをカード表示、空ワークスペースは折りたたみ
- **セッションサイドバー** — 左ペインにセッション一覧（タイトル・日時・使用モデル）
- **チャット閲覧** — 右ペインに選択したセッションのメッセージをフルWidth表示
- **Markdown レンダリング** — 見出し・コードブロック・リスト・引用をライトテーマで表示
- **ツール呼び出し表示** — ターミナルコマンド・ファイル操作等を折りたたみ表示
- `.json` / `.jsonl` 両フォーマット対応（`.jsonl` 優先）
- OS ネイティブのストレージパスを自動検出（手動コピー不要）

## 技術スタック

| 項目 | 内容 |
|------|------|
| デスクトップフレームワーク | Tauri v2 |
| バックエンド | Rust（ファイル I/O・セッション解析） |
| フロントエンド | React 18 + React Router v6 |
| ビルドツール | Vite 5 |
| スタイル | Tailwind CSS v3 |
| 言語 | Rust / TypeScript |
| テスト | Vitest（フロントエンド）/ cargo test（バックエンド） |

## 必要環境

- [Rust](https://www.rust-lang.org/tools/install)（1.77.2 以上）
- [Node.js](https://nodejs.org/) または [Bun](https://bun.sh/)
- [Tauri 前提条件](https://v2.tauri.app/start/prerequisites/)（OS 別に異なる）

## 起動方法

```bash
# 依存パッケージのインストール
npm install   # または bun install

# 開発モードで起動（ホットリロード対応）
npm run tauri:dev

# リリースビルド
npm run tauri:build
```

## データソース

OS のデフォルトパスを自動検出するため、手動コピーは不要：

| OS | パス |
|----|------|
| macOS | `~/Library/Application Support/Code/User/workspaceStorage` |
| Linux | `~/.config/Code/User/workspaceStorage` |
| Windows | `%APPDATA%\Code\User\workspaceStorage` |

## ディレクトリ構成

```
.
├── src/                              # React フロントエンド（SPA）
│   ├── main.tsx                      # エントリーポイント（HashRouter）
│   ├── App.tsx                       # ルート定義
│   ├── index.css                     # グローバルスタイル（Tailwind）
│   ├── components/
│   │   ├── Icons.tsx                 # インライン SVG アイコン
│   │   ├── Layout.tsx                # レイアウトコンポーネント
│   │   └── Markdown.tsx              # Markdown レンダリングコンポーネント
│   ├── services/
│   │   ├── workspace.ts              # Tauri IPC ラッパー（ワークスペース）
│   │   └── session.ts                # Tauri IPC ラッパー（セッション）
│   ├── features/
│   │   ├── workspaces/
│   │   │   ├── WorkspacesPage.tsx    # ワークスペース一覧ページ
│   │   │   └── types.ts              # WorkspaceInfo 型
│   │   ├── workspace/
│   │   │   └── WorkspacePage.tsx     # ワークスペース詳細（セッション一覧）
│   │   ├── sessions/
│   │   │   ├── SessionsSidebar.tsx   # セッション一覧サイドバー
│   │   │   ├── types.ts              # RawResponseItem 等のローフォーマット型
│   │   │   └── parsers/
│   │   │       ├── response.ts       # レスポンスアイテム抽出（フロントエンド用）
│   │   │       ├── response.test.ts  # response.ts ユニットテスト
│   │   │       ├── jsonl.test.ts     # applyPatch / applyInsert ユニットテスト
│   │   │       └── json.ts           # JSON パーサー（フロントエンド用）
│   │   └── chat/
│   │       └── ChatPage.tsx          # チャット閲覧ページ
│   └── shared/
│       ├── types.ts                  # 共通型定義（ChatMessage, ToolCall, ChatSession）
│       ├── markdown.ts               # Markdown → HTML 変換（md() 関数）
│       ├── markdown.test.ts          # markdown.ts ユニットテスト
│       └── utils.ts                  # 共通ユーティリティ（formatDate, shortModel）
├── src-tauri/                        # Rust バックエンド（Tauri）
│   ├── Cargo.toml
│   ├── tauri.conf.json
│   └── src/
│       ├── main.rs                   # Tauri エントリーポイント
│       ├── lib.rs                    # AppState・コマンド登録・ストレージパス検出
│       └── commands/
│           ├── mod.rs                # コマンドモジュール宣言
│           ├── workspace.rs          # list_workspaces / get_workspace_folder
│           ├── session.rs            # list_sessions / get_session（解析ロジック）
│           └── session_tests.rs      # session.rs ユニットテスト
├── docs/
│   ├── plan.md                       # 要求定義・機能仕様・アーキテクチャ
│   └── tauri-migration.md            # Tauri 移行記録
├── package.json
├── vite.config.ts
├── tsconfig.json
└── tailwind.config.js
```

## テスト

```bash
# フロントエンドテスト（Vitest）
npm test

# バックエンドテスト（cargo test）
cd src-tauri && cargo test
```
