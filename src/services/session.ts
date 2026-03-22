import { invoke } from "@tauri-apps/api/core";
import type { ChatSession } from "../shared/types";

interface RawChatSession {
  id: string;
  workspaceId: string;
  title: string;
  createdAt: number | null;
  modelId: string;
  messages: Array<{
    role: "user" | "assistant";
    text: string;
    toolCalls?: Array<{ name: string; arguments: string; output?: string }>;
    timestamp?: number;
    modelId?: string;
  }>;
  source: "json" | "jsonl";
}

function convert(raw: RawChatSession): ChatSession {
  return {
    ...raw,
    createdAt: raw.createdAt != null ? new Date(raw.createdAt) : null,
  };
}

export async function listSessions(workspaceId: string): Promise<ChatSession[]> {
  const raw = await invoke<RawChatSession[]>("list_sessions", { workspaceId });
  return raw.map(convert);
}

export async function getSession(
  workspaceId: string,
  sessionId: string,
): Promise<ChatSession | null> {
  const raw = await invoke<RawChatSession | null>("get_session", {
    workspaceId,
    sessionId,
  });
  return raw ? convert(raw) : null;
}

export async function getStorageDir(): Promise<string> {
  return invoke<string>("get_storage_dir");
}
