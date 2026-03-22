import type {
  JsonlLine0, JsonlPatch, JsonlSessionState,
  RawRequest,
} from "../types.ts";
import type { ChatSession, ChatMessage } from "../../../shared/types.ts";
import { extractTextAndTools } from "./response.ts";

/** プロトタイプ汚染を引き起こす危険なキーを拒否する */
const BLOCKED_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * JSONL パッチ（kパス＋v値）をステートオブジェクトに適用する。
 * オブジェクトキーと配列インデックスの両方のパスセグメントに対応する。
 */
function applyPatch(state: JsonlSessionState, path: (string | number)[], value: unknown): void {
  if (path.length === 0) return;

  let node: Record<string, unknown> | unknown[] = state as Record<string, unknown>;

  for (let i = 0; i < path.length - 1; i++) {
    const key = path[i];
    if (BLOCKED_KEYS.has(String(key))) return;
    const nextKey = path[i + 1];

    let child = (node as Record<string, unknown>)[key as string];
    if (child === undefined || child === null) {
      // 次のキーが数値なら配列、そうでなければオブジェクトを作成する
      child = typeof nextKey === "number" ? [] : {};
      (node as Record<string, unknown>)[key as string] = child;
    }
    node = child as Record<string, unknown> | unknown[];
  }

  const lastKey = path[path.length - 1];
  if (BLOCKED_KEYS.has(String(lastKey))) return;
  (node as Record<string, unknown>)[lastKey as string] = value;
}

/**
 * kind:2 = 配列への挿入パッチ。
 * path は挿入先の配列へのパス、insertIndex は挿入位置を示す。
 * 既存要素を上書きせず splice で挿入し、後続要素を後ろにシフトする。
 */
function applyInsert(
  state: JsonlSessionState,
  arrayPath: (string | number)[],
  insertIndex: number,
  value: unknown,
): void {
  if (arrayPath.length === 0) return;

  let node: Record<string, unknown> | unknown[] = state as Record<string, unknown>;

  for (let i = 0; i < arrayPath.length - 1; i++) {
    const key = arrayPath[i];
    if (BLOCKED_KEYS.has(String(key))) return;
    const child = (node as Record<string, unknown>)[key as string];
    if (child === undefined || child === null) return;
    node = child as Record<string, unknown> | unknown[];
  }

  const lastKey = arrayPath[arrayPath.length - 1];
  if (BLOCKED_KEYS.has(String(lastKey))) return;

  const target = (node as Record<string, unknown>)[lastKey as string];
  if (Array.isArray(target)) {
    const items = Array.isArray(value) ? value : [value];
    target.splice(insertIndex, 0, ...items);
  }
}

function buildMessages(requests: RawRequest[]): ChatMessage[] {
  const msgs: ChatMessage[] = [];
  for (const req of requests) {
    if (!req.message?.text && (req.response?.length ?? 0) === 0) continue;

    const { text, toolCalls } = extractTextAndTools(req.response ?? []);
    const modelId = req.result?.metadata?.modelId ?? req.modelId ?? "";

    // ユーザーメッセージがある場合のみ吹き出しを追加（空テキストの空白吹き出しを防ぐ）
    const userText = req.message?.text?.trim() ?? "";
    if (userText) {
      msgs.push({ role: "user", text: req.message!.text, timestamp: req.timestamp });
    }
    msgs.push({
      role: "assistant",
      text,
      toolCalls: toolCalls.length > 0 ? toolCalls : undefined,
      timestamp: req.timestamp,
      modelId,
    });
  }
  return msgs;
}

export async function parseJsonlSession(
  filePath: string,
  sessionId: string,
  workspaceId: string,
): Promise<ChatSession> {
  const MAX_SIZE = 50 * 1024 * 1024;
  const f = Bun.file(filePath);
  if (f.size > MAX_SIZE) throw new Error(`Session file too large (${Math.round(f.size / 1024 / 1024)} MB): ${filePath}`);
  const text = await f.text();
  const lines = text.split("\n");

  // 空オブジェクトから開始し、kind:0 で初期化、kind:1/2 で順次パッチを適用する
  const state: JsonlSessionState = {};

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;

    let parsed: Record<string, unknown>;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }

    const kind = parsed.kind;

    if (kind === 0) {
      // 初期スナップショット: 全フィールドをステートにコピーする
      const v = (parsed as JsonlLine0).v;
      Object.assign(state, v);
    } else if (kind === 1) {
      // kind:1 = 値の上書きパッチ: path k の位置に v をセット
      const patch = parsed as unknown as JsonlPatch;
      if (Array.isArray(patch.k)) {
        applyPatch(state, patch.k, patch.v);
      }
    } else if (kind === 2) {
      // kind:2 = 配列への挿入パッチ: path k の配列に v を index i で挿入
      // i が省略された場合は末尾に追加する
      const patch = parsed as unknown as JsonlPatch;
      if (Array.isArray(patch.k)) {
        const insertIndex = typeof patch.i === "number" ? patch.i : Infinity;
        applyInsert(state, patch.k, insertIndex, patch.v);
      }
    }
  }

  // タイトル優先順位: customTitle > 最初のリクエストメッセージ
  const requests = (state.requests ?? []) as RawRequest[];
  const customTitle = state.customTitle;
  const title =
    (customTitle && typeof customTitle === "string" ? customTitle : null) ||
    requests[0]?.message?.text?.slice(0, 60) ||
    "(no title)";

  // モデルID優先順位: inputState.selectedModel.identifier > selectedModel > 最初のリクエスト
  const selectedModelObj = state.inputState?.selectedModel;
  const modelId =
    (typeof selectedModelObj === "object" && selectedModelObj !== null
      ? (selectedModelObj as Record<string, unknown>).identifier as string | undefined
      : undefined) ||
    (typeof state.selectedModel === "string" ? state.selectedModel : undefined) ||
    requests[0]?.result?.metadata?.modelId ||
    requests[0]?.modelId ||
    "";

  const messages = buildMessages(requests);

  return {
    id: sessionId,
    workspaceId,
    title,
    createdAt: state.creationDate ? new Date(state.creationDate as number) : null,
    modelId,
    messages,
    source: "jsonl",
  };
}
