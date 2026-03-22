/**
 * .json / .jsonl パーサー共通のレスポンスアイテム抽出ロジック。
 *
 * Response item formats observed in real data:
 * - { kind: null/undefined, value: "markdown text" }
 *   → assistant prose text
 * - { kind: null/undefined, value: "\n```\n" }
 *   → code fence marker (file edit placeholder). codeblockUri + textEditGroup が続く。
 * - { kind: "inlineReference", inlineReference: { name, location } }
 *   → インラインのファイル/シンボル参照。name をインラインコードとして表示する。
 * - { kind: "codeblockUri", uri, isEdit }
 *   → 直前のコードフェンスが対象とするファイルパス
 * - { kind: "textEditGroup", uri, edits }
 *   → AIがファイルに書き込んだ実際のコード。edits[0][0].text に内容がある。
 * - { kind: "toolInvocationSerialized", toolId, toolSpecificData, invocationMessage }
 *   → ツール呼び出し（ターミナル、ファイル読み込みなど）
 * - { kind: "mcpServersStarting" | "prepareToolInvocation" | "undoStop" | "thinking" | ... }
 *   → メタデータ、スキップする
 */

import type { RawResponseItem } from "../types.ts";
import type { ToolCall } from "../../../shared/types.ts";

/** ファイル拡張子をコードフェンスの言語名に変換する */
function extToLang(ext: string): string {
  const map: Record<string, string> = {
    rs: "rust", ts: "typescript", tsx: "typescript", js: "javascript",
    jsx: "javascript", py: "python", toml: "toml", json: "json",
    md: "markdown", sh: "bash", go: "go", cpp: "cpp", c: "c",
    java: "java", yaml: "yaml", yml: "yaml",
  };
  return map[ext] ?? ext;
}

// ──────────────────────────────────────────────
// フェンスステートマシン（イミュータブル）
// ──────────────────────────────────────────────

type FenceState = {
  readonly insideFence: boolean;
  readonly pendingFile: string;
  readonly pendingCode: string;
};

const FENCE_CLOSED: FenceState = { insideFence: false, pendingFile: "", pendingCode: "" };

/** フェンスマーカーに応じてステートを遷移させ、閉じた場合はコードブロック文字列を返す */
function toggleFence(state: FenceState): { next: FenceState; block: string | null } {
  if (!state.insideFence) {
    return { next: { insideFence: true, pendingFile: "", pendingCode: "" }, block: null };
  }
  if (state.pendingCode) {
    const ext = state.pendingFile.split(".").pop() ?? "";
    const lang = extToLang(ext);
    const block = `\n\n\`\`\`${lang}\n${state.pendingCode}\n\`\`\`\n\n`;
    return { next: FENCE_CLOSED, block };
  }
  return { next: FENCE_CLOSED, block: null };
}

// ──────────────────────────────────────────────
// 型ガード関数
// ──────────────────────────────────────────────

function asRecord(v: unknown): Record<string, unknown> | undefined {
  return v !== null && typeof v === "object" && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : undefined;
}

function asString(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function asNestedEdit(edits: unknown): string | undefined {
  if (!Array.isArray(edits)) return undefined;
  const inner = edits[0];
  if (!Array.isArray(inner)) return undefined;
  return asString(asRecord(inner[0])?.text);
}

// ──────────────────────────────────────────────
// 各 kind ハンドラ
// ──────────────────────────────────────────────

/** inlineReference アイテムをインラインコード文字列に変換する */
function handleInlineReference(item: RawResponseItem): string {
  const ref = asRecord(item.inlineReference);
  if (!ref) return "";
  const name = asString(ref.name);
  if (name) return `\`${name}\``;
  const fsPath = asString(ref.fsPath) ?? asString(ref.path);
  if (fsPath) {
    const basename = fsPath.split("/").pop() ?? fsPath;
    return basename ? `\`${basename}\`` : "";
  }
  return "";
}

/** toolInvocationSerialized アイテムを ToolCall に変換する */
function handleToolInvocation(item: RawResponseItem): ToolCall {
  const toolId = asString(item.toolId) ?? "tool";
  const tsd = asRecord(item.toolSpecificData);

  const args = ((): string => {
    if (tsd?.kind === "terminal") {
      const cmdLine = asRecord(tsd.commandLine);
      return asString(cmdLine?.toolEdited) ?? asString(cmdLine?.original) ?? "";
    }
    // invocationMessage は string または { value: string } のオブジェクト形式の両方が存在する
    const msg = item.invocationMessage;
    if (!msg) return "";
    return asString(msg) ?? asString(asRecord(msg)?.value) ?? "";
  })();

  const output = ((): string | undefined => {
    if (tsd?.kind !== "terminal") return undefined;
    const cmdOut = asRecord(tsd.terminalCommandOutput);
    return cmdOut?.text ? asString(cmdOut.text) : undefined;
  })();

  return { name: toolId, arguments: args, output };
}

// ──────────────────────────────────────────────
// メイン関数
// ──────────────────────────────────────────────

export function extractTextAndTools(
  items: RawResponseItem[],
): { text: string; toolCalls: ToolCall[] } {
  const textParts: string[] = [];
  const toolCalls: ToolCall[] = [];
  let fenceState: FenceState = FENCE_CLOSED;

  for (const item of items) {
    const kind = item.kind;

    // kind が null/undefined で string の value を持つアイテム（アシスタントのテキスト）
    if ((kind === null || kind === undefined) && typeof item.value === "string") {
      const val = item.value;

      // コードフェンスマーカー（\n```\n）の検出
      // 複数フェンスが連結された値（\n```\n\n```\n 等）にも対応する
      if (/^(\n```\w*\n)+$/.test(val)) {
        const fenceCount = (val.match(/\n```\w*\n/g) ?? []).length;
        for (let fi = 0; fi < fenceCount; fi++) {
          const { next, block } = toggleFence(fenceState);
          fenceState = next;
          if (block) textParts.push(block);
        }
        continue;
      }

      if (val) textParts.push(val);
      continue;
    }

    // inlineReference: シンボル/ファイルへのインライン参照をインラインコードとして表示
    if (kind === "inlineReference") {
      const text = handleInlineReference(item);
      if (text) textParts.push(text);
      continue;
    }

    // codeblockUri: ファイル編集ブロックのターゲットファイルパス
    if (kind === "codeblockUri") {
      const uri = asRecord(item.uri);
      const file = asString(uri?.fsPath) ?? asString(uri?.path) ?? "";
      fenceState = { ...fenceState, pendingFile: file };
      continue;
    }

    // textEditGroup: AIがファイルに書き込んだ実際のコード内容
    if (kind === "textEditGroup") {
      const code = asNestedEdit(item.edits);
      if (code !== undefined) {
        fenceState = { ...fenceState, pendingCode: code };
      }
      continue;
    }

    // ツール呼び出し
    if (kind === "toolInvocationSerialized") {
      toolCalls.push(handleToolInvocation(item));
      continue;
    }

    // mcpServersStarting, prepareToolInvocation, undoStop, thinking 等はスキップ
  }

  // インライン要素（inlineReference 等）とテキストを自然に連結するため "" で結合する。
  // 各テキストアイテムは必要な \n\n を自前で持っており、join("\n") だと余分な改行が入る。
  return { text: textParts.join(""), toolCalls };
}
