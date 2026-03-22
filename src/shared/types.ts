export interface ChatMessage {
  role: "user" | "assistant";
  text: string;
  toolCalls?: ToolCall[];
  timestamp?: number;
  modelId?: string;
}

export interface ToolCall {
  name: string;
  arguments: string;
  output?: string;
}

export interface ChatSession {
  id: string;
  workspaceId: string;
  title: string;
  createdAt: Date | null;
  modelId: string;
  messages: ChatMessage[];
  source: "json" | "jsonl";
}
