import { md } from "../shared/markdown";

/**
 * Markdownレンダラー。md() は入力を HTML エスケープしてから変換するため、
 * 自前の静的タグ以外は注入しない。リンクは http(s) のみ許可。
 * データソースはローカルの VSCode セッションファイルのみ。
 */
export function Markdown({ text }: { text: string }) {
  // md() が HTML エスケープ → 制御済みタグのみ注入する順で処理するため安全
  const safeHtml = md(text);
  return (
    // eslint-disable-next-line react/no-danger
    <div className="markdown" dangerouslySetInnerHTML={{ __html: safeHtml }} />
  );
}
