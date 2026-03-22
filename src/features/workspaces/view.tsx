import type { FC } from "hono/jsx";
import { CenteredLayout } from "../../shared/layout.tsx";
import { IconFolder } from "../../shared/icons.tsx";
import type { WorkspaceInfo } from "./types.ts";
import { formatDate } from "../../shared/utils.ts";

function projectName(folder: string): string {
  return folder.split("/").pop() || folder;
}

export const WorkspacesPage: FC<{ workspaces: WorkspaceInfo[] }> = ({ workspaces }) => {
  const active = workspaces.filter((w) => w.sessionCount > 0);
  const empty  = workspaces.filter((w) => w.sessionCount === 0);
  return (
    <CenteredLayout title="Workspaces – Copilot Logs">
      <h1 class="text-2xl font-bold mb-1 text-gray-900">Workspaces</h1>
      <p class="text-gray-400 text-sm mb-8">{active.length} active · {empty.length} empty</p>

      <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {active.map((ws) => (
          <a
            href={`/workspace/${ws.id}`}
            key={ws.id}
            class="block bg-white border border-gray-200 rounded-lg p-4 hover:border-gray-300 hover:shadow-md transition-all group"
          >
            <div class="flex items-start gap-2">
              <IconFolder size={15} class="text-gray-400 group-hover:text-blue-500 transition-colors mt-0.5 shrink-0" />
              <div class="min-w-0">
                <div class="font-semibold text-gray-800 truncate text-sm group-hover:text-blue-700">{projectName(ws.folder)}</div>
                <div class="text-xs text-gray-400 truncate mt-0.5">{ws.folder}</div>
                <div class="mt-2.5 flex items-center gap-2 flex-wrap">
                  <span class="inline-flex items-center gap-1 text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-medium">
                    {ws.sessionCount} session{ws.sessionCount !== 1 ? "s" : ""}
                  </span>
                  {ws.lastModified && (
                    <span class="text-xs text-gray-400">{formatDate(ws.lastModified)}</span>
                  )}
                </div>
              </div>
            </div>
          </a>
        ))}
      </div>

      {empty.length > 0 && (
        <details class="mt-8" aria-label={`${empty.length} empty workspaces`}>
          <summary class="text-xs text-gray-400 cursor-pointer hover:text-gray-600 select-none">
            {empty.length} empty workspaces
          </summary>
          <div class="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 mt-3">
            {empty.map((ws) => (
              <a
                href={`/workspace/${ws.id}`}
                key={ws.id}
                class="block bg-gray-50 border border-gray-200 rounded-lg p-3 hover:bg-white hover:shadow-sm transition-all opacity-60 hover:opacity-100"
              >
                <div class="text-xs font-medium text-gray-500 truncate">{projectName(ws.folder)}</div>
                <div class="text-xs text-gray-400 truncate mt-0.5">{ws.folder}</div>
              </a>
            ))}
          </div>
        </details>
      )}
    </CenteredLayout>
  );
};
