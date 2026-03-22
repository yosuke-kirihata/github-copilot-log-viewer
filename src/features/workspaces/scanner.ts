import { join } from "node:path";
import { readdir } from "node:fs/promises";
import type { WorkspaceInfo, WorkspaceJson } from "./types.ts";

const STORAGE_DIR = process.env.STORAGE_DIR ?? join(import.meta.dir, "../../../workspaceStorage");

/**
 * セッションファイルを全解析せずに作成日時だけを取得する。
 * - .jsonl: 各行を走査して kind:0 の v.creationDate を読む
 * - .json:  requests[0].timestamp を読む
 */
async function peekSessionDate(filePath: string): Promise<Date | null> {
  try {
    if (filePath.endsWith(".jsonl")) {
      const text = await Bun.file(filePath).text();
      for (const raw of text.split("\n")) {
        const line = raw.trim();
        if (!line) continue;
        try {
          const parsed = JSON.parse(line) as Record<string, unknown>;
          if (parsed.kind === 0) {
            const v = parsed.v as Record<string, unknown> | undefined;
            const d = v?.creationDate;
            if (typeof d === "number" || typeof d === "string") return new Date(d as number);
          }
        } catch { continue; }
      }
    } else {
      const raw = await Bun.file(filePath).json() as Record<string, unknown>;
      const requests = raw.requests as Array<Record<string, unknown>> | undefined;
      const ts = requests?.[0]?.timestamp;
      if (typeof ts === "number" || typeof ts === "string") return new Date(ts as number);
    }
  } catch (err) {
    console.warn(`[workspaces/scanner] peekSessionDate failed for ${filePath}:`, err instanceof Error ? err.message : err);
  }
  return null;
}

export async function listWorkspaces(): Promise<WorkspaceInfo[]> {
  const results: WorkspaceInfo[] = [];
  const entries = await readdir(STORAGE_DIR, { withFileTypes: true });

  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const wsDir = join(STORAGE_DIR, entry.name);

    let folder = "(unknown)";
    try {
      const raw = await Bun.file(join(wsDir, "workspace.json")).json() as WorkspaceJson;
      folder = decodeURIComponent(raw.folder ?? "").replace(/^file:\/\//, "");
    } catch (err) {
      console.warn(`[workspaces/scanner] workspace.json read failed for ${wsDir}:`, err instanceof Error ? err.message : err);
    }

    // セッションファイルを列挙し、最新の作成日時を取得する
    let sessionCount = 0;
    let lastModified: Date | null = null;
    try {
      const files = (await readdir(join(wsDir, "chatSessions"))) as string[];
      // 同一セッションIDに対して .jsonl を優先し .json の重複を除外する
      const seen = new Set<string>();
      const sessionFiles: string[] = [];
      for (const ext of ["jsonl", "json"]) {
        for (const f of files) {
          if (!f.endsWith(`.${ext}`)) continue;
          const id = f.replace(/\.(json|jsonl)$/, "");
          if (!seen.has(id)) { seen.add(id); sessionFiles.push(f); }
        }
      }
      sessionCount = sessionFiles.length;
      for (const f of sessionFiles) {
        const d = await peekSessionDate(join(wsDir, "chatSessions", f));
        if (d && (!lastModified || d > lastModified)) lastModified = d;
      }
    } catch (err) {
      console.warn(`[workspaces/scanner] chatSessions scan failed for ${wsDir}:`, err instanceof Error ? err.message : err);
    }

    results.push({ id: entry.name, folder, sessionCount, lastModified });
  }

  // 最新セッション日時の降順でソート。日時なしは末尾にフォルダ名でソート
  return results.sort((a, b) => {
    if (a.lastModified && b.lastModified) return b.lastModified.getTime() - a.lastModified.getTime();
    if (a.lastModified) return -1;
    if (b.lastModified) return 1;
    return a.folder.localeCompare(b.folder);
  });
}
