export interface WorkspaceJson {
  folder?: string;
}

export interface WorkspaceInfo {
  id: string;       // ハッシュ化されたディレクトリ名
  folder: string;   // デコード済みの元パス
  sessionCount: number;
  lastModified: Date | null;
}
