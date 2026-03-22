/**
 * 軽量な Markdown → HTML 変換関数。
 *
 * 安全性: 入力テキストを最初のステップで HTML エスケープ（& < >）してから変換を行う。
 * テンプレート置換には自前の静的 HTML タグのみを注入する。
 * リンク URL は http(s) スキームのみ許可する。
 */
export function md(text: string): string {
  if (!text) return "";

  // 1. 入力を HTML エスケープして既存の HTML が漏れ出さないようにする
  let s = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  // 2. コードブロックをプレースホルダーに退避（後続の変換ルールが中身を誤処理しないよう保護）
  const codeBlocks: string[] = [];
  s = s.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<pre><code class="lang-${lang}">${code}</code></pre>`);
    return `\x00CODE${idx}\x00`;
  });
  s = s.replace(/`([^`]+)`/g, (_, code) => {
    const idx = codeBlocks.length;
    codeBlocks.push(`<code>${code}</code>`);
    return `\x00CODE${idx}\x00`;
  });
  s = s.replace(/^### (.+)$/gm, "<h3>$1</h3>");
  s = s.replace(/^## (.+)$/gm, "<h2>$1</h2>");
  s = s.replace(/^# (.+)$/gm, "<h1>$1</h1>");
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  // links: URLをhttp(s)のみ許可し、javascript:などの危険なスキームを無効化する
  s = s.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, url) => {
    const safeUrl = /^https?:\/\//i.test(url) ? url : "#";
    return `<a href="${safeUrl}" target="_blank" rel="noreferrer noopener">${label}</a>`;
  });
  s = s.replace(/^[-*] (.+)$/gm, "<li>$1</li>");
  s = s.replace(/(<li>.*<\/li>\n?)+/g, (block) => `<ul>${block}</ul>`);
  s = s.replace(/^&gt; (.+)$/gm, "<blockquote>$1</blockquote>");
  // paragraphs: 空の段落は除去し、ブロック要素はそのまま、それ以外を <p> で包む
  s = s.split(/\n{2,}/)
    .filter((para) => para.trim() !== "")
    .map((para) => {
      if (/^<(h[1-6]|pre|ul|ol|li|blockquote)/.test(para.trim())) return para;
      return `<p>${para.replace(/\n/g, "<br>")}</p>`;
    }).join("\n");

  // 3. コードブロックのプレースホルダーを復元
  s = s.replace(/\x00CODE(\d+)\x00/g, (_, i) => codeBlocks[Number(i)]);

  return s;
}
