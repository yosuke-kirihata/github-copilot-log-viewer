import type { FC } from "hono/jsx";
import { Layout } from "../../shared/layout.tsx";
import type { ChatSession } from "../../shared/types.ts";
import { formatDate, shortModel } from "../../shared/utils.ts";

export const SessionsPage: FC<{
  workspaceId: string;
  folder: string;
  sessions: ChatSession[];
}> = ({ workspaceId, folder, sessions }) => (
  <Layout title={`Sessions – ${folder}`}>
    <div class="mb-4 text-sm text-gray-500">
      <a href="/" class="hover:text-blue-400">Workspaces</a>
      <span class="mx-2">/</span>
      <span class="text-gray-300">{folder.split("/").pop()}</span>
    </div>
    <h1 class="text-xl font-bold mb-1 truncate">{folder}</h1>
    <p class="text-gray-500 text-sm mb-6">{sessions.length} sessions</p>

    {sessions.length === 0 ? (
      <p class="text-gray-500">No sessions found.</p>
    ) : (
      <div class="flex flex-col gap-2">
        {sessions.map((s) => (
          <a
            href={`/workspace/${workspaceId}/session/${s.id}`}
            key={s.id}
            class="flex flex-col sm:flex-row sm:items-center gap-2 bg-gray-900 border border-gray-800 rounded-lg px-4 py-3 hover:border-blue-600 hover:bg-gray-800 transition-colors"
          >
            <div class="flex-1 min-w-0">
              <div class="text-white text-sm truncate">{s.title}</div>
              <div class="text-xs text-gray-500 mt-0.5">{formatDate(s.createdAt)}</div>
            </div>
            <div class="flex items-center gap-3 shrink-0">
              {s.modelId && (
                <span class="text-xs bg-gray-800 border border-gray-700 rounded px-2 py-0.5 text-gray-400">
                  {shortModel(s.modelId)}
                </span>
              )}
              <span class="text-xs text-gray-500">
                {s.messages.filter((m) => m.role === "user").length} msgs
              </span>
              <span class="text-xs text-gray-600">{s.source}</span>
            </div>
          </a>
        ))}
      </div>
    )}
  </Layout>
);
