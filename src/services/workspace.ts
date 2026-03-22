import { invoke } from "@tauri-apps/api/core";
import type { WorkspaceInfo } from "../features/workspaces/types";

interface RawWorkspaceInfo {
  id: string;
  folder: string;
  sessionCount: number;
  lastModified: number | null;
}

function convert(raw: RawWorkspaceInfo): WorkspaceInfo {
  return {
    ...raw,
    lastModified: raw.lastModified != null ? new Date(raw.lastModified) : null,
  };
}

export async function listWorkspaces(): Promise<WorkspaceInfo[]> {
  const raw = await invoke<RawWorkspaceInfo[]>("list_workspaces");
  return raw.map(convert);
}

export async function getWorkspaceFolder(workspaceId: string): Promise<string> {
  return invoke<string>("get_workspace_folder", { workspaceId });
}
