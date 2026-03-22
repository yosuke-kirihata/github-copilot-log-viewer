import type { FC } from "hono/jsx";
import { SplitLayout } from "../../shared/layout.tsx";
import { SessionsSidebar } from "../sessions/sidebar.tsx";
import { IconTool, IconMessages } from "../../shared/icons.tsx";
import type { ChatSession, ChatMessage, ToolCall } from "../../shared/types.ts";
import { md } from "../../shared/markdown.ts";

const ToolCallView: FC<{ call: ToolCall }> = ({ call }) => (
  <details class="my-2 border border-gray-200 rounded-lg overflow-hidden text-sm" aria-label={`Tool call: ${call.name}`}>
    <summary class="px-3 py-2 bg-gray-100 cursor-pointer select-none flex items-center gap-2 hover:bg-gray-200">
      <IconTool size={13} class="text-amber-500 shrink-0" />
      <span class="text-amber-700 font-mono text-xs">{call.name}</span>
    </summary>
    <div class="bg-gray-50 p-3">
      {call.arguments && (
        <pre class="text-xs text-gray-600 overflow-x-auto whitespace-pre-wrap">{call.arguments}</pre>
      )}
      {call.output && (
        <>
          <div class="text-xs text-gray-400 mt-2 mb-1">Output:</div>
          <pre class="text-xs text-green-700 overflow-x-auto whitespace-pre-wrap max-h-48">{call.output}</pre>
        </>
      )}
    </div>
  </details>
);

const MessageView: FC<{ msg: ChatMessage }> = ({ msg }) => {
  const isUser = msg.role === "user";
  return (
    <div class={`flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}>
      <div class={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shadow-sm ${isUser ? "bg-blue-500 text-white" : "bg-violet-100 text-violet-700 border border-violet-200"}`}>
        {isUser ? "U" : "C"}
      </div>
      <div class={`flex-1 flex flex-col gap-1 ${isUser ? "items-end" : "items-start"}`}>
        {msg.modelId && (
          <span class="text-xs text-gray-400">{msg.modelId.replace(/^copilot\//, "")}</span>
        )}
        {isUser ? (
          <div class="max-w-[75%] bg-blue-500 rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm text-white whitespace-pre-wrap shadow-sm leading-relaxed">
            {msg.text}
          </div>
        ) : (
          <div class="w-full bg-white border border-gray-200 rounded-2xl rounded-tl-sm px-5 py-4 text-sm text-gray-800 shadow-sm leading-relaxed">
            {msg.toolCalls?.map((tc, i) => <ToolCallView key={i} call={tc} />)}
            {msg.text && (
              <div
                class="markdown"
                // 安全: md() が入力を HTML エスケープしてから変換するため XSS リスクなし。
                // データはローカルの VSCode Copilot セッションファイルのみで外部入力ではない。
                dangerouslySetInnerHTML={{ __html: md(msg.text) }}
              />
            )}
            {!msg.text && !msg.toolCalls?.length && (
              <span class="text-gray-400 italic">(empty response)</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export const ChatPage: FC<{
  session: ChatSession;
  workspaceId: string;
  folder: string;
  allSessions: ChatSession[];
}> = ({ session, workspaceId, folder, allSessions }) => (
  <SplitLayout
    title={`${session.title} – Copilot Logs`}
    sidebar={
      <SessionsSidebar
        workspaceId={workspaceId}
        folder={folder}
        sessions={allSessions}
        activeSessionId={session.id}
      />
    }
  >
    <div class="shrink-0 border-b border-gray-200 px-6 py-2.5 flex items-center gap-4 text-xs bg-white">
      <span class="text-gray-700 font-medium truncate flex-1 min-w-0">{session.title}</span>
      <div class="flex items-center gap-4 shrink-0 text-gray-400">
        {session.modelId && (
          <span class="text-purple-600">{session.modelId.replace(/^copilot\//, "")}</span>
        )}
        {session.createdAt && (
          <span>{session.createdAt.toLocaleString("ja-JP", { dateStyle: "short", timeStyle: "short" })}</span>
        )}
        <span>{session.messages.filter((m) => m.role === "user").length} turns</span>
        <span class="text-gray-300">{session.source}</span>
      </div>
    </div>

    <div class="flex-1 overflow-y-auto px-6 py-8">
      <div class="max-w-4xl mx-auto flex flex-col gap-7">
        {session.messages.map((msg, i) => (
          <MessageView key={i} msg={msg} />
        ))}
      </div>
    </div>
  </SplitLayout>
);

/** ワークスペースを開いたがセッションが未選択の場合に表示する空状態コンポーネント。 */
export const SessionSelectPrompt: FC<{
  workspaceId: string;
  folder: string;
  allSessions: ChatSession[];
}> = ({ workspaceId, folder, allSessions }) => (
  <SplitLayout
    title={`${folder.split("/").pop()} – Copilot Logs`}
    sidebar={
      <SessionsSidebar
        workspaceId={workspaceId}
        folder={folder}
        sessions={allSessions}
      />
    }
  >
    <div class="flex-1 flex items-center justify-center text-gray-300 flex-col gap-3">
      <IconMessages size={48} class="text-gray-300" />
      <p class="text-sm text-gray-400">左のリストからセッションを選択してください</p>
    </div>
  </SplitLayout>
);
