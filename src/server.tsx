import { Hono } from "hono";
import { listWorkspaces } from "./features/workspaces/scanner.ts";
import { listSessions, getSession } from "./features/sessions/scanner.ts";
import { WorkspacesPage } from "./features/workspaces/view.tsx";
import { ChatPage, SessionSelectPrompt } from "./features/chat/view.tsx";

const app = new Hono();

/** URLパラメータとして安全なID（英数字・ハイフン・アンダースコアのみ）か検証する */
function isSafeId(id: string): boolean {
  return /^[a-zA-Z0-9_-]+$/.test(id);
}

// ── ワークスペース一覧 ────────────────────────────────────────
app.get("/", async (c) => {
  const workspaces = await listWorkspaces();
  return c.html(<WorkspacesPage workspaces={workspaces} />);
});

// ── ワークスペース: セッション一覧（サイドバー）＋空状態 ──────
app.get("/workspace/:id", async (c) => {
  const id = c.req.param("id");
  if (!isSafeId(id)) return c.text("Invalid workspace ID", 400);
  const [sessions, workspaces] = await Promise.all([
    listSessions(id),
    listWorkspaces(),
  ]);
  const ws = workspaces.find((w) => w.id === id);
  return c.html(
    <SessionSelectPrompt
      workspaceId={id}
      folder={ws?.folder ?? id}
      allSessions={sessions}
    />
  );
});

// ── チャット閲覧（サイドバー＋メインパネル）─────────────────
app.get("/workspace/:wsId/session/:sessionId", async (c) => {
  const wsId = c.req.param("wsId");
  const sessionId = c.req.param("sessionId");
  if (!isSafeId(wsId) || !isSafeId(sessionId)) return c.text("Invalid ID", 400);

  const [session, sessions, workspaces] = await Promise.all([
    getSession(wsId, sessionId),
    listSessions(wsId),
    listWorkspaces(),
  ]);

  if (!session) {
    return c.html(<div style="padding:2rem;color:red">Session not found</div>, 404);
  }

  const ws = workspaces.find((w) => w.id === wsId);
  return c.html(
    <ChatPage
      session={session}
      workspaceId={wsId}
      folder={ws?.folder ?? wsId}
      allSessions={sessions}
    />
  );
});

const port = Number(process.env.PORT ?? 3000);
console.log(`Copilot Logs Viewer listening on http://localhost:${port}`);

export default { port, fetch: app.fetch };
