import { join } from "node:path";
import { readdir } from "node:fs/promises";
import type { ChatSession } from "../../shared/types.ts";
import { parseJsonSession } from "./parsers/json.ts";
import { parseJsonlSession } from "./parsers/jsonl.ts";

const STORAGE_DIR = process.env.STORAGE_DIR ?? join(import.meta.dir, "../../../workspaceStorage");

/** パスがSTORAGE_DIR配下に収まっているか検証する */
function assertWithinStorage(resolved: string): void {
  if (!resolved.startsWith(STORAGE_DIR + "/") && resolved !== STORAGE_DIR) {
    throw new Error(`Path traversal detected: ${resolved}`);
  }
}

export async function listSessions(workspaceId: string): Promise<ChatSession[]> {
  const sessionsDir = join(STORAGE_DIR, workspaceId, "chatSessions");
  assertWithinStorage(sessionsDir);
  const sessions: ChatSession[] = [];
  const seen = new Set<string>();

  let files: string[];
  try {
    files = await readdir(sessionsDir);
  } catch {
    return sessions;
  }

  // .jsonl を .json より前にソート: 同一セッションIDの .json をスキップするため
  files.sort((a, b) => {
    if (a.endsWith(".jsonl") && b.endsWith(".json")) return -1;
    if (a.endsWith(".json") && b.endsWith(".jsonl")) return 1;
    return a.localeCompare(b);
  });

  for (const name of files) {
    if (!name.endsWith(".json") && !name.endsWith(".jsonl")) continue;
    const sessionId = name.replace(/\.(json|jsonl)$/, "");
    if (seen.has(sessionId)) continue;
    seen.add(sessionId);

    const filePath = join(sessionsDir, name);
    try {
      if (name.endsWith(".jsonl")) {
        sessions.push(await parseJsonlSession(filePath, sessionId, workspaceId));
      } else {
        const raw = await Bun.file(filePath).json();
        sessions.push(parseJsonSession(raw, sessionId, workspaceId));
      }
    } catch (err) {
      console.warn(`[sessions/scanner] Skipping ${name}:`, err instanceof Error ? err.message : err);
    }
  }

  return sessions.sort((a, b) => {
    const ta = a.createdAt?.getTime() ?? 0;
    const tb = b.createdAt?.getTime() ?? 0;
    return tb - ta;
  });
}

export async function getSession(
  workspaceId: string,
  sessionId: string,
): Promise<ChatSession | null> {
  const sessionsDir = join(STORAGE_DIR, workspaceId, "chatSessions");
  assertWithinStorage(sessionsDir);

  for (const ext of ["jsonl", "json"]) {
    const filePath = join(sessionsDir, `${sessionId}.${ext}`);
    assertWithinStorage(filePath);
    const f = Bun.file(filePath);
    if (!(await f.exists())) continue;

    try {
      if (ext === "jsonl") {
        return await parseJsonlSession(filePath, sessionId, workspaceId);
      } else {
        const raw = await f.json();
        return parseJsonSession(raw, sessionId, workspaceId);
      }
    } catch {
      return null;
    }
  }
  return null;
}
