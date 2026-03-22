import { invoke } from "@tauri-apps/api/core";
import type { WorkspaceInfo } from "../features/workspaces/types";

interface RawWorkspaceInfo {
  id: string;
  folder: string;
  sessionCount: number;
  lastModified: number | null;
}

function convert(raw: RawWorkspaceInfo): WorkspaceInfo {
  return {
    ...raw,
    lastModified: raw.lastModified != null ? new Date(raw.lastModified) : null,
  };
}

// モジュールロード時にフェッチを開始しておく（アプリ起動と同時にバックグラウンドで実行）
let prefetchPromise: Promise<WorkspaceInfo[]> | null = null;
let cache: WorkspaceInfo[] | null = null;

export function prefetchWorkspaces(): void {
  if (!prefetchPromise) {
    prefetchPromise = invoke<RawWorkspaceInfo[]>("list_workspaces")
      .then((raw) => {
        const result = raw.map(convert);
        cache = result;
        return result;
      })
      .catch(() => {
        prefetchPromise = null;
        return [];
      });
  }
}

/** 前回取得結果を同期的に返す（キャッシュなければ null）*/
export function getCachedWorkspaces(): WorkspaceInfo[] | null {
  return cache;
}

/** 常に最新データをフェッチしてキャッシュを更新する */
export async function listWorkspaces(): Promise<WorkspaceInfo[]> {
  // 参照を先に取り出してから null にリセットすることで、並列呼び出し時の二重リクエストを防ぐ
  const p = prefetchPromise;
  prefetchPromise = null;
  if (p) {
    return await p;
  }
  const raw = await invoke<RawWorkspaceInfo[]>("list_workspaces");
  const result = raw.map(convert);
  cache = result;
  return result;
}

export async function getWorkspaceFolder(workspaceId: string): Promise<string> {
  return invoke<string>("get_workspace_folder", { workspaceId });
}
