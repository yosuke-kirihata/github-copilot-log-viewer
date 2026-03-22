import type { FC } from "hono/jsx";
import { IconLogo } from "./icons.tsx";

/** 固定ヘッダー付き全画面レイアウト。子要素が残りの高さを占有する。 */
export const Layout: FC<{ title?: string; children?: unknown }> = ({ title, children }) => (
  <html lang="ja" class="h-full">
    <head>
      <meta charset="UTF-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      <title>{title ?? "Copilot Logs Viewer"}</title>
      <script src="https://cdn.tailwindcss.com"></script>
      <style>{`
        html, body { height: 100%; overflow: hidden; }
        .markdown h1 { font-size:1.5rem; font-weight:700; margin:1rem 0 .5rem; color:#111827; }
        .markdown h2 { font-size:1.25rem; font-weight:700; margin:.8rem 0 .4rem; color:#111827; }
        .markdown h3 { font-size:1.1rem; font-weight:600; margin:.6rem 0 .3rem; color:#111827; }
        .markdown p  { margin:.5rem 0; line-height:1.75; color:#374151; }
        .markdown ul, .markdown ol { padding-left:1.5rem; margin:.5rem 0; color:#374151; }
        .markdown li { margin:.3rem 0; line-height:1.65; }
        .markdown pre { background:#f8fafc; color:#1e293b; padding:1rem 1.25rem; border-radius:.5rem; overflow-x:auto; margin:.75rem 0; font-size:.82rem; border:1px solid #e2e8f0; line-height:1.6; }
        .markdown code { background:#f1f5f9; color:#0f172a; padding:.15rem .35rem; border-radius:.3rem; font-size:.82rem; border:1px solid #e2e8f0; }
        .markdown pre code { background:none; padding:0; border:none; }
        .markdown blockquote { border-left:3px solid #93c5fd; background:#eff6ff; padding:.5rem 1rem; color:#1e40af; margin:.5rem 0; border-radius:0 .375rem .375rem 0; }
        .markdown a { color:#2563eb; text-decoration:underline; }
        .markdown table { border-collapse:collapse; margin:.4rem 0; }
        .markdown th, .markdown td { border:1px solid #e5e7eb; padding:.3rem .6rem; color:#374151; }
        .markdown th { background:#f9fafb; font-weight:600; }
        ::-webkit-scrollbar { width: 6px; height: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: #d1d5db; border-radius: 3px; }
        ::-webkit-scrollbar-thumb:hover { background: #9ca3af; }
      `}</style>
    </head>
    <body class="bg-white text-gray-800 h-full flex flex-col font-sans">
      <nav class="shrink-0 bg-white border-b border-gray-200 shadow-sm px-5 h-12 flex items-center gap-3">
        <a href="/" class="text-blue-600 font-bold hover:text-blue-500 flex items-center gap-2">
          <IconLogo size={18} class="text-blue-500" />
          <span>Copilot Logs</span>
        </a>
      </nav>
      <div class="flex-1 overflow-hidden bg-gray-50">
        {children}
      </div>
    </body>
  </html>
);

/** サイドバーが不要なページ（ワークスペース一覧等）向けの中央揃えレイアウト。 */
export const CenteredLayout: FC<{ title?: string; children?: unknown }> = ({ title, children }) => (
  <Layout title={title}>
    <div class="h-full overflow-y-auto bg-gray-50">
      <div class="max-w-5xl mx-auto px-6 py-8">
        {children}
      </div>
    </div>
  </Layout>
);

/** 2ペイン分割レイアウト: 固定左サイドバー＋スクロール可能な右コンテンツ。 */
export const SplitLayout: FC<{
  title?: string;
  sidebar: unknown;
  children?: unknown;
}> = ({ title, sidebar, children }) => (
  <Layout title={title}>
    <div class="flex h-full">
      <aside class="w-72 shrink-0 border-r border-gray-200 flex flex-col overflow-hidden bg-white">
        {sidebar}
      </aside>
      <main class="flex-1 overflow-hidden flex flex-col bg-gray-50">
        {children}
      </main>
    </div>
  </Layout>
);
