import { Link } from "react-router-dom";
import { IconArrowLeft } from "../../components/Icons";
import type { ChatSession } from "../../shared/types";
import { formatDate, shortModel } from "../../shared/utils";

export function SessionsSidebar({
  workspaceId,
  folder,
  sessions,
  activeSessionId,
}: {
  workspaceId: string;
  folder: string;
  sessions: ChatSession[];
  activeSessionId?: string;
}) {
  const projectName = folder.split("/").pop() || folder;

  return (
    <>
      <div className="shrink-0 px-4 py-3 border-b border-gray-200 bg-white">
        <Link
          to="/"
          className="text-xs text-gray-400 hover:text-blue-500 flex items-center gap-1 mb-1"
        >
          <IconArrowLeft size={12} />
          <span>Workspaces</span>
        </Link>
        <div
          className="font-semibold text-gray-800 truncate text-sm"
          title={folder}
        >
          {projectName}
        </div>
        <div className="text-xs text-gray-400 mt-0.5">
          {sessions.length} sessions
        </div>
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {sessions.length === 0 ? (
          <p className="px-4 py-3 text-sm text-gray-400">No sessions found.</p>
        ) : (
          sessions.map((s) => {
            const isActive = s.id === activeSessionId;
            const userCount = s.messages.filter((m) => m.role === "user").length;
            return (
              <Link
                key={s.id}
                to={`/workspace/${encodeURIComponent(workspaceId)}/session/${encodeURIComponent(s.id)}`}
                aria-current={isActive ? "page" : undefined}
                className={`block px-4 py-3 border-l-2 border-b border-b-gray-100 transition-colors ${
                  isActive
                    ? "border-l-blue-500 bg-blue-50 text-gray-900"
                    : "border-l-transparent hover:border-l-gray-300 hover:bg-gray-50 text-gray-600"
                }`}
              >
                <div
                  className={`text-xs leading-snug line-clamp-2 mb-1.5 ${
                    isActive ? "font-medium text-gray-900" : "text-gray-700"
                  }`}
                >
                  {s.title === "(no title)" ? (
                    <span className="italic text-gray-400">(no title)</span>
                  ) : (
                    s.title
                  )}
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs text-gray-400">
                    {formatDate(s.createdAt)}
                  </span>
                  {s.modelId && (
                    <span
                      className={`text-xs px-1.5 py-0.5 rounded font-mono ${
                        isActive
                          ? "bg-blue-100 text-blue-700"
                          : "bg-gray-100 text-gray-500"
                      }`}
                    >
                      {shortModel(s.modelId)}
                    </span>
                  )}
                  {userCount > 0 && (
                    <span className="text-xs text-gray-400">{userCount}q</span>
                  )}
                </div>
              </Link>
            );
          })
        )}
      </div>
    </>
  );
}
