# Tauri デスクトップアプリ移行設計書

## 1. 移行の背景と目的

### 現状の課題

現在のアプリは **Bun + Hono + JSX** によるローカルWebサーバーとして実装されており、
利用するには以下の手順が必要になっている。

1. ターミナルで `bun run dev` を実行
2. ブラウザで `http://localhost:3000` を開く

このツールは GitHub Copilot / Claude Code のセッションログを閲覧するためのもので、
URLを外部に共有する用途はなく、デスクトップアプリとして提供する方が自然である。

### Tauri を選ぶ理由

| 観点 | 理由 |
|------|------|
| ネイティブ体験 | OS のトレイ、ファイルダイアログ、通知などに統合可能 |
| 配布の容易さ | `.dmg` / `.exe` / `.AppImage` を生成してアプリとして配布できる |
| セキュリティ | Rust バックエンドにより型安全なファイルアクセスが保証される |
| Webview 活用 | 既存の HTML/CSS/TypeScript 資産をほぼそのまま再利用できる |
| バンドルサイズ | Electron より大幅に小さい（Webview はOS標準を利用） |

---

## 2. アーキテクチャ変更の全体像

### Before（現状）

```
[ターミナル]
  └─ bun run src/server.tsx
        │
        │  HTTP (localhost:3000)
        ▼
[ブラウザ]
  └─ Hono SSR → HTML レスポンス
        │
        └─ node:fs/promises + Bun.file() でファイルを読む
```

### After（移行後）

```
[デスクトップアプリ (Tauri)]
  ├─ Webview (フロントエンド)
  │    └─ Vite + React + TypeScript
  │         └─ invoke("list_sessions", ...) ─────┐
  │                                               │ IPC
  └─ Rust バックエンド (Tauri Core) ◀────────────┘
       └─ tokio::fs でファイルを読む
```

### 主要変更サマリー

| 要素 | Before | After |
|------|--------|-------|
| ランタイム | Bun | Rust (Tauri Core) |
| HTTPサーバー | Hono v4.7 | 削除（Tauri IPC に置換） |
| JSX ランタイム | `hono/jsx`（SSR） | `react`（クライアントサイド） |
| レンダリング | サーバーサイド | クライアントサイド（SPA） |
| ビルドツール | Bun バンドラー | Vite + `@vitejs/plugin-react` |
| CSS | Tailwind CDN | `tailwindcss` + `postcss`（Vite経由） |
| FSアクセス | `Bun.file()` | `tokio::fs::read_to_string()` |
| 環境変数 | `process.env.STORAGE_DIR` | `tauri::State<AppState>` |
| 開発コマンド | `bun run dev` | `npm run tauri dev` |
| 配布 | なし（ローカル実行のみ） | `.dmg` / `.exe` / `.AppImage` |

---

## 3. ファイル移行マッピング

### 削除されるファイル

| ファイル | 理由 |
|---------|------|
| `src/server.tsx` | Tauri がウィンドウを管理するため、Hono ルーターは不要 |

### Rust に移植されるファイル

| 現状 (TypeScript) | 移行後 (Rust) |
|------------------|---------------|
| `src/features/workspaces/scanner.ts` | `src-tauri/src/commands/workspace.rs` |
| `src/features/sessions/scanner.ts` | `src-tauri/src/commands/session.rs` |
| `assertWithinStorage()` | `assert_within_storage()` in `session.rs` |
| `BLOCKED_KEYS`（プロトタイプ汚染防止） | Rust の型システムで構造的に排除 |

### フロントエンドに移植されるファイル（変更少）

| 現状 | 移行後 | 変更点 |
|------|--------|--------|
| `src/shared/types.ts` | `src/shared/types.ts` | なし |
| `src/shared/markdown.ts` | `src/shared/markdown.ts` | なし |
| `src/shared/utils.ts` | `src/shared/utils.ts` | なし |
| `src/shared/icons.tsx` | `src/components/Icons.tsx` | import文の調整のみ |
| `src/features/sessions/types.ts` | `src/features/sessions/types.ts` | なし |
| `src/features/workspaces/types.ts` | `src/features/workspaces/types.ts` | なし |
| `src/features/sessions/parsers/` | `src/features/sessions/parsers/` | なし（純粋 TS） |

### React に書き直されるファイル

| 現状 (Hono JSX / SSR) | 移行後 (React TSX / クライアント) |
|----------------------|----------------------------------|
| `src/shared/layout.tsx` | `src/components/Layout.tsx` |
| `src/features/workspaces/view.tsx` | `src/features/workspaces/WorkspacesPage.tsx` |
| `src/features/sessions/sidebar.tsx` | `src/features/sessions/SessionsSidebar.tsx` |
| `src/features/sessions/view.tsx` | 削除（未使用のため） |
| `src/features/chat/view.tsx` | `src/features/chat/ChatPage.tsx` |

### 新規追加されるファイル

| ファイル | 役割 |
|---------|------|
| `src/main.tsx` | React エントリーポイント |
| `src/App.tsx` | React Router によるルーティング |
| `src/components/Markdown.tsx` | `markdown.ts` のラッパーコンポーネント |
| `src/services/workspace.ts` | `invoke("list_workspaces")` のラッパー |
| `src/services/session.ts` | `invoke("list_sessions")`, `invoke("get_session")` のラッパー |
| `src-tauri/` | Rust バックエンド全体（後述） |
| `src-tauri/Cargo.lock` | Rust 依存の lock ファイル（アプリは commit する慣習） |
| `index.html` | Vite の SPA エントリー（ルートに置くのが Vite の慣習） |
| `vite.config.ts` | Vite ビルド設定 |
| `tsconfig.node.json` | `vite.config.ts` 用 TypeScript 設定（Vite の慣習） |

---

## 4. 新ディレクトリ構成

`create-tauri-app --template react-ts` が生成する構成を基準とし、
本プロジェクト固有のファイルを追加した構成。

```
github-copilot-logs/
├── package.json               # react, vite, @tauri-apps/api 等
├── vite.config.ts             # Vite 設定
├── index.html                 # SPA エントリー（Vite の慣習でルートに置く）
├── tsconfig.json              # src/ 向け TypeScript 設定（jsxImportSource: "react"）
├── tsconfig.node.json         # vite.config.ts 向け TypeScript 設定（Vite の慣習）
│
├── src/                       # フロントエンド（React + TypeScript）
│   ├── main.tsx               # ReactDOM.createRoot()
│   ├── App.tsx                # ルーター定義
│   │
│   ├── components/            # 共有UIコンポーネント
│   │   ├── Layout.tsx         # ← shared/layout.tsx から移植・React化
│   │   ├── Icons.tsx          # ← shared/icons.tsx から移植
│   │   └── Markdown.tsx       # markdown.ts のラッパー
│   │
│   ├── features/
│   │   ├── workspaces/
│   │   │   ├── types.ts       # そのまま移植
│   │   │   └── WorkspacesPage.tsx  # view.tsx をReact化
│   │   ├── sessions/
│   │   │   ├── types.ts       # そのまま移植
│   │   │   ├── SessionsSidebar.tsx
│   │   │   └── parsers/       # jsonl/response パーサー（変更なし）
│   │   │       ├── json.ts
│   │   │       ├── jsonl.ts
│   │   │       ├── jsonl.test.ts
│   │   │       ├── response.ts
│   │   │       └── response.test.ts
│   │   └── chat/
│   │       └── ChatPage.tsx   # view.tsx をReact化
│   │
│   ├── services/              # Tauri IPC ラッパー（新規）
│   │   ├── workspace.ts       # invoke("list_workspaces")
│   │   └── session.ts         # invoke("list_sessions"), get_session
│   │
│   └── shared/                # 純粋 TS ユーティリティ（変更なし）
│       ├── types.ts
│       ├── markdown.ts
│       └── utils.ts
│
├── src-tauri/                 # Rust バックエンド（Tauri の慣習でこの名前・位置）
│   ├── Cargo.toml
│   ├── Cargo.lock             # アプリは Cargo.lock を commit する（Tauri の慣習）
│   ├── tauri.conf.json        # アプリ設定（名前、ウィンドウサイズ等）
│   ├── build.rs               # tauri_build::build()
│   ├── icons/                 # アプリアイコン（各プラットフォーム向け）
│   ├── gen/                   # ⚠ 自動生成（手動編集不可）tauri build 時に生成
│   │   └── schemas/           #   capabilities の JSON Schema 等
│   ├── capabilities/
│   │   └── default.json       # FSアクセス権限設定（v2 の新機能）
│   └── src/
│       ├── main.rs            # 薄いラッパー（lib::run() を呼ぶだけ）
│       ├── lib.rs             # Tauri ビルダー + コマンド登録
│       ├── error.rs           # 共通エラー型（AppError enum）
│       └── commands/
│           ├── mod.rs
│           ├── workspace.rs   # #[command] list_workspaces
│           └── session.rs     # #[command] list_sessions, get_session
│
└── docs/
    ├── plan.md
    └── tauri-migration.md     # このファイル
```

### Tauri 慣習との対応

| 項目 | 慣習 | 本構成 |
|------|------|--------|
| フロントエンド | `src/` | `src/` ✓ |
| Rust バックエンド | `src-tauri/` | `src-tauri/` ✓ |
| SPA エントリー | `index.html`（ルート） | `index.html` ✓ |
| Vite 設定 | `vite.config.ts`（ルート） | `vite.config.ts` ✓ |
| Vite 用 TS 設定 | `tsconfig.node.json`（ルート） | `tsconfig.node.json` ✓ |
| Cargo.lock | `src-tauri/Cargo.lock` | `src-tauri/Cargo.lock` ✓ |
| アプリ設定 | `src-tauri/tauri.conf.json` | `src-tauri/tauri.conf.json` ✓ |
| 権限設定（v2） | `src-tauri/capabilities/` | `src-tauri/capabilities/` ✓ |
| 自動生成 | `src-tauri/gen/`（git 管理外） | `src-tauri/gen/` ✓ |

---

## 5. 主要な技術変更の詳細

### 5.1 JSX ランタイムの変更

```json
// tsconfig.json の変更
// Before
{ "jsxImportSource": "hono/jsx" }

// After
{ "jsxImportSource": "react" }
```

```typescript
// コンポーネントの変更（Hono JSX → React）
// Before
import type { FC } from "hono/jsx";

// After
import type { FC } from "react";
```

### 5.2 ルーティングの変更

```typescript
// Before: Hono ルーター（サーバーサイド）
const app = new Hono();
app.get("/", ...);
app.get("/workspace/:id", ...);

// After: React Router（クライアントサイド）
// src/App.tsx
import { BrowserRouter, Routes, Route } from "react-router-dom";

<Routes>
  <Route path="/" element={<WorkspacesPage />} />
  <Route path="/workspace/:wsId" element={<SessionsSidebar />} />
  <Route path="/workspace/:wsId/session/:sessionId" element={<ChatPage />} />
</Routes>
```

### 5.3 データ取得の変更（Tauri IPC）

```typescript
// Before: Hono ルーターでサーバーサイドデータ取得
// src/server.tsx
const workspaces = await listWorkspaces();
return c.html(<WorkspacesPage workspaces={workspaces} />);

// After: フロントエンドから invoke() で取得
// src/services/workspace.ts
import { invoke } from "@tauri-apps/api/core";
import type { WorkspaceInfo } from "../features/workspaces/types";

export async function listWorkspaces(): Promise<WorkspaceInfo[]> {
  return invoke<WorkspaceInfo[]>("list_workspaces");
}

// src/features/workspaces/WorkspacesPage.tsx
const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>([]);
useEffect(() => {
  listWorkspaces().then(setWorkspaces);
}, []);
```

### 5.4 Rust コマンド定義

```rust
// src-tauri/src/commands/workspace.rs
use tauri::command;
use crate::error::AppError;

#[command]
pub async fn list_workspaces(
    state: tauri::State<'_, AppState>,
) -> Result<Vec<WorkspaceInfo>, AppError> {
    let dir = state.storage_dir.lock().map_err(|_| AppError::LockError)?;
    scan_workspaces(&dir).await
}

// src-tauri/src/lib.rs
pub fn run() {
    tauri::Builder::default()
        .manage(AppState {
            storage_dir: Mutex::new(
                std::env::var("STORAGE_DIR")
                    .unwrap_or_else(|_| default_storage_dir())
            ),
        })
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            workspace::list_workspaces,
            session::list_sessions,
            session::get_session,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
```

### 5.5 セキュリティ設定（Tauri v2 Capabilities）

```json
// src-tauri/capabilities/default.json
{
  "$schema": "../gen/schemas/desktop-schema.json",
  "identifier": "default",
  "windows": ["main"],
  "permissions": [
    "core:default",
    {
      "identifier": "fs:allow-read-text-file",
      "allow": [{ "path": "$APPDATA/workspaceStorage/**" }]
    }
  ]
}
```

### 5.6 ビルド設定

```typescript
// vite.config.ts
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  clearScreen: false,
  server: {
    port: 5173,
    strictPort: true,
  },
  envPrefix: ["VITE_", "TAURI_"],
});
```

```json
// tauri.conf.json（抜粋）
{
  "productName": "Copilot Logs Viewer",
  "identifier": "com.example.copilot-logs-viewer",
  "build": {
    "devUrl": "http://localhost:5173",
    "beforeDevCommand": "npm run dev",
    "beforeBuildCommand": "npm run build",
    "frontendDist": "../dist"
  },
  "app": {
    "windows": [
      { "title": "Copilot Logs Viewer", "width": 1280, "height": 800 }
    ]
  }
}
```

---

## 6. Rust コマンド設計

### 公開コマンド一覧

| コマンド名 | 引数 | 戻り値 | 対応するTS関数 |
|-----------|------|--------|--------------|
| `list_workspaces` | なし | `Vec<WorkspaceInfo>` | `listWorkspaces()` |
| `list_sessions` | `workspace_id: String` | `Vec<ChatSession>` | `listSessions()` |
| `get_session` | `workspace_id: String`, `session_id: String` | `Option<ChatSession>` | `getSession()` |

### 引数命名規則

Rust（スネークケース）↔ JS/TS（キャメルケース）は Tauri が自動変換する。

```typescript
// JS 側（キャメルケース）
invoke("list_sessions", { workspaceId: "abc123" });

// Rust 側（スネークケース）
#[command]
async fn list_sessions(workspace_id: String) { ... }
```

### セキュリティ処理の移植

```rust
// assertWithinStorage() の Rust 版
pub fn assert_within_storage(storage_dir: &str, path: &Path) -> Result<(), AppError> {
    let canonical_storage = Path::new(storage_dir)
        .canonicalize()
        .map_err(|_| AppError::InvalidPath)?;
    let canonical_path = path
        .canonicalize()
        .map_err(|_| AppError::InvalidPath)?;

    if !canonical_path.starts_with(&canonical_storage) {
        return Err(AppError::PathTraversal);
    }
    Ok(())
}
```

`BLOCKED_KEYS`（プロトタイプ汚染防止）については、Rust は動的オブジェクト操作を行わないため、
`serde` の型付きデシリアライズにより構造的に排除される。

---

## 7. 開発コマンドの変更

| 操作 | Before | After |
|------|--------|-------|
| 開発サーバー起動 | `bun run dev` | `npm run tauri dev` |
| ビルド | なし | `npm run tauri build` |
| テスト（フロント） | `bun test` | `npm test` (vitest) |
| テスト（Rust） | なし | `cargo test` |

`npm run tauri dev` は内部で以下を同時に起動する:

1. **Vite 開発サーバー** (`localhost:5173`) — HMR 対応のフロントエンド
2. **Tauri ウィンドウ** — Rust バックエンドを内包したネイティブウィンドウ

---

## 8. 段階的移行フェーズ

### Phase 1: プロジェクト初期化

- `npm create tauri-app` または `cargo tauri init` で Tauri v2 プロジェクトを初期化
- Vite + React + TypeScript テンプレートを選択
- `@tauri-apps/api` をインストール

### Phase 2: フロントエンド移植

- `tsconfig.json` の `jsxImportSource` を `react` に変更
- `src/shared/` と `src/features/sessions/parsers/` はそのままコピー
- Hono JSX コンポーネントを React に書き直し（`c.html()` の廃止）
- React Router でルーティングを実装
- Tailwind CSS を CDN から `tailwindcss` パッケージに移行

### Phase 3: Rust バックエンド実装

- `src-tauri/src/commands/workspace.rs` に `list_workspaces` を実装
- `src-tauri/src/commands/session.rs` に `list_sessions`, `get_session` を実装
- `assertWithinStorage()` を Rust に移植
- `src-tauri/capabilities/default.json` でファイルアクセス権限を設定

### Phase 4: IPC 接続

- `src/services/workspace.ts`, `src/services/session.ts` を実装
- フロントエンドコンポーネントを `invoke()` ベースに切り替え
- エラーハンドリングを統一

### Phase 5: テスト・ビルド・パッケージング

- `cargo test` で Rust ユニットテトを実行
- `vitest` でフロントエンドテストを実行（既存の `*.test.ts` を移行）
- `npm run tauri build` でパッケージを生成
- `.dmg` (macOS) / `.exe` (Windows) / `.AppImage` (Linux) の動作確認
