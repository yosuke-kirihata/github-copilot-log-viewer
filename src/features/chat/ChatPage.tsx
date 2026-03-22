import type { ChatMessage, ChatSession, ToolCall } from "../../shared/types";
import { Markdown } from "../../components/Markdown";
import { IconTool } from "../../components/Icons";

function ToolCallView({ call }: { call: ToolCall }) {
  return (
    <details
      className="my-2 border border-gray-200 rounded-lg overflow-hidden text-sm"
      aria-label={`Tool call: ${call.name}`}
    >
      <summary className="px-3 py-2 bg-gray-100 cursor-pointer select-none flex items-center gap-2 hover:bg-gray-200">
        <IconTool size={13} className="text-amber-500 shrink-0" />
        <span className="text-amber-700 font-mono text-xs">{call.name}</span>
      </summary>
      <div className="bg-gray-50 p-3">
        {call.arguments && (
          <pre className="text-xs text-gray-600 overflow-x-auto whitespace-pre-wrap">
            {call.arguments}
          </pre>
        )}
        {call.output && (
          <>
            <div className="text-xs text-gray-400 mt-2 mb-1">Output:</div>
            <pre className="text-xs text-green-700 overflow-x-auto whitespace-pre-wrap max-h-48">
              {call.output}
            </pre>
          </>
        )}
      </div>
    </details>
  );
}

function MessageView({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === "user";
  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}>
      <div
        className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold shadow-sm ${
          isUser
            ? "bg-blue-500 text-white"
            : "bg-violet-100 text-violet-700 border border-violet-200"
        }`}
      >
        {isUser ? "U" : "C"}
      </div>
      <div
        className={`flex-1 flex flex-col gap-1 ${isUser ? "items-end" : "items-start"}`}
      >
        {msg.modelId && (
          <span className="text-xs text-gray-400">
            {msg.modelId.replace(/^copilot\//, "")}
          </span>
        )}
        {isUser ? (
          <div className="max-w-[75%] bg-blue-500 rounded-2xl rounded-tr-sm px-4 py-2.5 text-sm text-white whitespace-pre-wrap shadow-sm leading-relaxed">
            {msg.text}
          </div>
        ) : (
          <div className="w-full bg-white border border-gray-200 rounded-2xl rounded-tl-sm px-5 py-4 text-sm text-gray-800 shadow-sm leading-relaxed">
            {msg.toolCalls?.map((tc, i) => (
              <ToolCallView key={i} call={tc} />
            ))}
            {msg.text && <Markdown text={msg.text} />}
            {!msg.text && !msg.toolCalls?.length && (
              <span className="text-gray-400 italic">(empty response)</span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function ChatPanel({ session }: { session: ChatSession }) {
  return (
    <>
      <div className="shrink-0 border-b border-gray-200 px-6 py-2.5 flex items-center gap-4 text-xs bg-white">
        <span className="text-gray-700 font-medium truncate flex-1 min-w-0">
          {session.title}
        </span>
        <div className="flex items-center gap-4 shrink-0 text-gray-400">
          {session.modelId && (
            <span className="text-purple-600">
              {session.modelId.replace(/^copilot\//, "")}
            </span>
          )}
          {session.createdAt && (
            <span>
              {session.createdAt.toLocaleString("ja-JP", {
                dateStyle: "short",
                timeStyle: "short",
              })}
            </span>
          )}
          <span>
            {session.messages.filter((m) => m.role === "user").length} turns
          </span>
          <span className="text-gray-300">{session.source}</span>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-6 py-8">
        <div className="max-w-4xl mx-auto flex flex-col gap-7">
          {session.messages.map((msg, i) => (
            <MessageView key={i} msg={msg} />
          ))}
        </div>
      </div>
    </>
  );
}
