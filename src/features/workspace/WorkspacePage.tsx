import { useEffect, useState } from "react";
import { useLocation, useParams, Route, Routes } from "react-router-dom";
import { SplitLayout } from "../../components/Layout";
import { IconMessages } from "../../components/Icons";
import { SessionsSidebar } from "../sessions/SessionsSidebar";
import { ChatPanel } from "../chat/ChatPage";
import type { ChatSession } from "../../shared/types";
import { listSessions } from "../../services/session";
import { getWorkspaceFolder } from "../../services/workspace";

function EmptyState() {
  return (
    <div className="flex-1 flex items-center justify-center text-gray-300 flex-col gap-3">
      <IconMessages size={48} className="text-gray-300" />
      <p className="text-sm text-gray-400">
        左のリストからセッションを選択してください
      </p>
    </div>
  );
}

function ChatPanelRoute({ sessions }: { sessions: ChatSession[] }) {
  const { sessionId } = useParams<{ sessionId: string }>();
  const session = sessions.find((s) => s.id === sessionId);

  if (!session) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <p className="text-sm text-gray-400">Session not found.</p>
      </div>
    );
  }

  return <ChatPanel session={session} />;
}

export default function WorkspacePage() {
  const { wsId = "" } = useParams<{ wsId: string }>();
  const location = useLocation();

  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [folder, setFolder] = useState<string>(
    (location.state as { folder?: string } | null)?.folder ?? "",
  );
  const [loading, setLoading] = useState(true);
  const [sessionError, setSessionError] = useState<string | null>(null);

  useEffect(() => {
    setSessions([]);
    setSessionError(null);
    setLoading(true);

    listSessions(wsId)
      .then(setSessions)
      .catch(() => setSessionError("セッション一覧の読み込みに失敗しました。"))
      .finally(() => setLoading(false));

    // folder は router state から渡されるため、未取得の場合のみフォールバックとして取得する
    // wsId が変わったとき folder も location.state 経由で更新されるため、依存配列への追加は不要
    if (!folder) {
      getWorkspaceFolder(wsId)
        .then(setFolder)
        .catch(() => setFolder(wsId));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wsId]);

  // 現在の URL パスからアクティブなセッション ID を取得する
  const pathParts = location.pathname.split("/");
  const sessionIdx = pathParts.indexOf("session");
  const activeSessionId =
    sessionIdx !== -1 ? decodeURIComponent(pathParts[sessionIdx + 1] ?? "") : undefined;

  const sidebar = (
    <SessionsSidebar
      workspaceId={wsId}
      folder={folder || wsId}
      sessions={sessions}
      activeSessionId={activeSessionId}
    />
  );

  return (
    <SplitLayout sidebar={sidebar}>
      {loading ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-sm text-gray-400">Loading sessions…</p>
        </div>
      ) : sessionError ? (
        <div className="flex-1 flex items-center justify-center">
          <p className="text-sm text-red-500">{sessionError}</p>
        </div>
      ) : (
        <Routes>
          <Route index element={<EmptyState />} />
          <Route
            path="session/:sessionId"
            element={<ChatPanelRoute sessions={sessions} />}
          />
        </Routes>
      )}
    </SplitLayout>
  );
}
