// ──────────────────────────────────────────────
// .json フォーマット（version 3）
// ──────────────────────────────────────────────

export interface RawJsonSession {
  version: number;
  responderUsername?: string;
  initialLocation?: string;
  requests: RawRequest[];
}

export interface RawRequest {
  requestId: string;
  timestamp?: number;
  message: { text: string };
  modelId?: string;
  response: RawResponseItem[];
  result?: { metadata?: { modelId?: string } };
}

// kind===null のアイテムは {value, supportThemeIcons, supportHtml, baseUri} を持つ
// kind==="toolInvocationSerialized" のアイテムは toolId, toolSpecificData 等を持つ
// フィールド構成が種別によって異なるため Record<string, unknown> で表現する
export type RawResponseItem = Record<string, unknown>;

// ──────────────────────────────────────────────
// .jsonl フォーマット（差分ログ）
// kind:0 以降の各行はパスベースのパッチ: { kind:1|2, k: (string|number)[], v: unknown }
// ──────────────────────────────────────────────

export interface JsonlLine0 {
  kind: 0;
  v: {
    version?: number;
    creationDate?: number;
    customTitle?: string;
    sessionId?: string;
    requests?: RawRequest[];
    selectedModel?: string;
    inputState?: { selectedModel?: { identifier?: string } };
    [key: string]: unknown;
  };
}

export interface JsonlPatch {
  kind: 1 | 2;
  k: (string | number)[];
  v: unknown;
  i?: number;  // 挿入インデックス（kind=2 のみ）
}

// 全 JSONL 行を適用して再構築されたセッション状態オブジェクト
export interface JsonlSessionState {
  version?: number;
  creationDate?: number;
  customTitle?: string;
  sessionId?: string;
  requests?: RawRequest[];
  selectedModel?: string;
  inputState?: { selectedModel?: { identifier?: string }; [key: string]: unknown };
  [key: string]: unknown;
}
