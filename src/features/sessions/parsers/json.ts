import type { RawJsonSession, RawRequest } from "../types.ts";
import type { ChatSession, ChatMessage } from "../../../shared/types.ts";
import { extractTextAndTools } from "./response.ts";

function parseRequest(req: RawRequest): ChatMessage[] {
  const { text, toolCalls } = extractTextAndTools(req.response ?? []);
  const modelId = req.result?.metadata?.modelId ?? req.modelId ?? "";
  const msgs: ChatMessage[] = [];

  // ユーザーメッセージがある場合のみ吹き出しを追加（空テキストの空白吹き出しを防ぐ）
  const userText = req.message?.text?.trim() ?? "";
  if (userText) {
    msgs.push({ role: "user", text: req.message.text, timestamp: req.timestamp });
  }

  msgs.push({
    role: "assistant",
    text,
    toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
    timestamp: req.timestamp,
    modelId,
  });

  return msgs;
}

export function parseJsonSession(
  raw: RawJsonSession,
  sessionId: string,
  workspaceId: string,
): ChatSession {
  const messages: ChatMessage[] = [];
  for (const req of raw.requests ?? []) {
    messages.push(...parseRequest(req));
  }

  const firstReq = raw.requests?.[0];
  const modelId = firstReq?.result?.metadata?.modelId ?? firstReq?.modelId ?? "";

  return {
    id: sessionId,
    workspaceId,
    title: firstReq?.message?.text?.slice(0, 60) ?? "(no title)",
    createdAt: firstReq?.timestamp ? new Date(firstReq.timestamp) : null,
    modelId,
    messages,
    source: "json",
  };
}
