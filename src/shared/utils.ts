/** 日付を短い日本語フォーマットで表示する */
export function formatDate(d: Date | null): string {
  if (!d) return "—";
  return d.toLocaleString("ja-JP", { dateStyle: "short", timeStyle: "short" });
}

/** モデルIDを表示用に短縮する（"copilot/" と "claude-" プレフィックスを除去）*/
export function shortModel(modelId: string): string {
  return modelId
    .replace(/^copilot\//, "")
    .replace(/^claude-/, "")
    .replace(/^gpt-/, "gpt-");
}
