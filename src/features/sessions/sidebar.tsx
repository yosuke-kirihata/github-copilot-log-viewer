import type { FC } from "hono/jsx";
import { IconArrowLeft } from "../../shared/icons.tsx";
import type { ChatSession } from "../../shared/types.ts";
import { formatDate, shortModel } from "../../shared/utils.ts";

export const SessionsSidebar: FC<{
  workspaceId: string;
  folder: string;
  sessions: ChatSession[];
  activeSessionId?: string;
}> = ({ workspaceId, folder, sessions, activeSessionId }) => {
  const projectName = folder.split("/").pop() || folder;
  return (
    <>
      <div class="shrink-0 px-4 py-3 border-b border-gray-200 bg-white">
        <a href="/" class="text-xs text-gray-400 hover:text-blue-500 flex items-center gap-1 mb-1">
          <IconArrowLeft size={12} />
          <span>Workspaces</span>
        </a>
        <div class="font-semibold text-gray-800 truncate text-sm" title={folder}>{projectName}</div>
        <div class="text-xs text-gray-400 mt-0.5">{sessions.length} sessions</div>
      </div>

      <div class="flex-1 overflow-y-auto py-1">
        {sessions.length === 0 ? (
          <p class="px-4 py-3 text-sm text-gray-400">No sessions found.</p>
        ) : (
          sessions.map((s) => {
            const isActive = s.id === activeSessionId;
            const userCount = s.messages.filter((m) => m.role === "user").length;
            return (
              <a
                key={s.id}
                href={`/workspace/${encodeURIComponent(workspaceId)}/session/${encodeURIComponent(s.id)}`}
                aria-current={isActive ? "page" : undefined}
                class={`block px-4 py-3 border-l-2 border-b border-b-gray-100 transition-colors ${
                  isActive
                    ? "border-l-blue-500 bg-blue-50 text-gray-900"
                    : "border-l-transparent hover:border-l-gray-300 hover:bg-gray-50 text-gray-600"
                }`}
              >
                <div class={`text-xs leading-snug line-clamp-2 mb-1.5 ${isActive ? "font-medium text-gray-900" : "text-gray-700"}`}>
                  {s.title === "(no title)" ? <span class="italic text-gray-400">(no title)</span> : s.title}
                </div>
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-xs text-gray-400">{formatDate(s.createdAt)}</span>
                  {s.modelId && (
                    <span class={`text-xs px-1.5 py-0.5 rounded font-mono ${isActive ? "bg-blue-100 text-blue-700" : "bg-gray-100 text-gray-500"}`}>
                      {shortModel(s.modelId)}
                    </span>
                  )}
                  {userCount > 0 && <span class="text-xs text-gray-400">{userCount}q</span>}
                </div>
              </a>
            );
          })
        )}
      </div>
    </>
  );
};
