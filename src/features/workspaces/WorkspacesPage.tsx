import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { CenteredLayout } from "../../components/Layout";
import { IconFolder } from "../../components/Icons";
import type { WorkspaceInfo } from "./types";
import { listWorkspaces, getCachedWorkspaces } from "../../services/workspace";
import { formatDate } from "../../shared/utils";

function projectName(folder: string): string {
  return folder.split("/").pop() || folder;
}

export default function WorkspacesPage() {
  const cached = getCachedWorkspaces();
  const [workspaces, setWorkspaces] = useState<WorkspaceInfo[]>(cached ?? []);
  const [loading, setLoading] = useState(cached === null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    listWorkspaces()
      .then(setWorkspaces)
      .catch(() => setError("ワークスペース一覧の読み込みに失敗しました。アプリを再起動してください。"))
      .finally(() => setLoading(false));
  }, []);

  const active = workspaces.filter((w) => w.sessionCount > 0);
  const empty = workspaces.filter((w) => w.sessionCount === 0);

  return (
    <CenteredLayout>
      <h1 className="text-2xl font-bold mb-1 text-gray-900">Workspaces</h1>
      {loading ? (
        <p className="text-gray-400 text-sm">Loading…</p>
      ) : error ? (
        <p className="text-red-500 text-sm">{error}</p>
      ) : (
        <>
          <p className="text-gray-400 text-sm mb-8">
            {active.length} active · {empty.length} empty
          </p>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {active.map((ws) => (
              <Link
                to={`/workspace/${ws.id}`}
                state={{ folder: ws.folder }}
                key={ws.id}
                className="block bg-white border border-gray-200 rounded-lg p-4 hover:border-gray-300 hover:shadow-md transition-all group"
              >
                <div className="flex items-start gap-2">
                  <IconFolder
                    size={15}
                    className="text-gray-400 group-hover:text-blue-500 transition-colors mt-0.5 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-gray-800 truncate text-sm group-hover:text-blue-700">
                      {projectName(ws.folder)}
                    </div>
                    <div className="text-xs text-gray-400 truncate mt-0.5">
                      {ws.folder}
                    </div>
                    <div className="mt-2.5 flex items-center gap-2 flex-wrap">
                      <span className="inline-flex items-center gap-1 text-xs bg-blue-50 text-blue-600 px-2 py-0.5 rounded-full font-medium">
                        {ws.sessionCount} session
                        {ws.sessionCount !== 1 ? "s" : ""}
                      </span>
                      {ws.lastModified && (
                        <span className="text-xs text-gray-400">
                          {formatDate(ws.lastModified)}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </Link>
            ))}
          </div>

          {empty.length > 0 && (
            <details className="mt-8" aria-label={`${empty.length} empty workspaces`}>
              <summary className="text-xs text-gray-400 cursor-pointer hover:text-gray-600 select-none">
                {empty.length} empty workspaces
              </summary>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 mt-3">
                {empty.map((ws) => (
                  <Link
                    to={`/workspace/${ws.id}`}
                    state={{ folder: ws.folder }}
                    key={ws.id}
                    className="block bg-gray-50 border border-gray-200 rounded-lg p-3 hover:bg-white hover:shadow-sm transition-all opacity-60 hover:opacity-100"
                  >
                    <div className="text-xs font-medium text-gray-500 truncate">
                      {projectName(ws.folder)}
                    </div>
                    <div className="text-xs text-gray-400 truncate mt-0.5">
                      {ws.folder}
                    </div>
                  </Link>
                ))}
              </div>
            </details>
          )}
        </>
      )}
    </CenteredLayout>
  );
}
