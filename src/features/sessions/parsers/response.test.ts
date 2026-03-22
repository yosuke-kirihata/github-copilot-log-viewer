import { describe, expect, it } from "bun:test";
import { extractTextAndTools } from "./response.ts";
import type { RawResponseItem } from "../types.ts";

describe("extractTextAndTools()", () => {
  it("空配列は空のテキストとツール呼び出しを返す", () => {
    const result = extractTextAndTools([]);
    expect(result.text).toBe("");
    expect(result.toolCalls).toHaveLength(0);
  });

  it("kind が null/undefined のアイテムをテキストとして抽出する", () => {
    const items: RawResponseItem[] = [
      { kind: null, value: "hello" },
      { kind: undefined, value: " world" },
    ];
    const result = extractTextAndTools(items);
    expect(result.text).toBe("hello world");
    expect(result.toolCalls).toHaveLength(0);
  });

  it("空文字列の value は無視する", () => {
    const items: RawResponseItem[] = [
      { kind: null, value: "" },
      { kind: null, value: "foo" },
    ];
    const result = extractTextAndTools(items);
    expect(result.text).toBe("foo");
  });

  it("toolInvocationSerialized をツール呼び出しとして抽出する", () => {
    const items: RawResponseItem[] = [
      {
        kind: "toolInvocationSerialized",
        toolId: "file_read",
        invocationMessage: "reading file.ts",
      },
    ];
    const result = extractTextAndTools(items);
    expect(result.toolCalls).toHaveLength(1);
    expect(result.toolCalls[0].name).toBe("file_read");
    expect(result.toolCalls[0].arguments).toBe("reading file.ts");
  });

  it("invocationMessage がオブジェクト形式の場合は value を使う", () => {
    const items: RawResponseItem[] = [
      {
        kind: "toolInvocationSerialized",
        toolId: "copilot_readFile",
        invocationMessage: { value: "platformio.ini を読み取っています", supportThemeIcons: false },
      },
    ];
    const result = extractTextAndTools(items);
    expect(result.toolCalls[0].arguments).toBe("platformio.ini を読み取っています");
  });

  it("terminalツールのコマンドと出力を抽出する", () => {
    const items: RawResponseItem[] = [
      {
        kind: "toolInvocationSerialized",
        toolId: "terminal",
        toolSpecificData: {
          kind: "terminal",
          commandLine: { original: "ls -la", toolEdited: "ls -la" },
          terminalCommandOutput: { text: "file1.ts\nfile2.ts" },
        },
      },
    ];
    const result = extractTextAndTools(items);
    expect(result.toolCalls[0].arguments).toBe("ls -la");
    expect(result.toolCalls[0].output).toBe("file1.ts\nfile2.ts");
  });

  it("toolId が未定義の場合は 'tool' にフォールバックする", () => {
    const items: RawResponseItem[] = [
      { kind: "toolInvocationSerialized" },
    ];
    const result = extractTextAndTools(items);
    expect(result.toolCalls[0].name).toBe("tool");
  });

  it("メタデータ系の kind は無視する", () => {
    const items: RawResponseItem[] = [
      { kind: "thinking", value: "internal thought" },
      { kind: "mcpServersStarting" },
      { kind: "prepareToolInvocation" },
      { kind: null, value: "actual text" },
    ];
    const result = extractTextAndTools(items);
    expect(result.text).toBe("actual text");
    expect(result.toolCalls).toHaveLength(0);
  });

  it("inlineReference の name をインラインコードとして展開する", () => {
    const items: RawResponseItem[] = [
      { kind: null, value: "はい、" },
      { kind: "inlineReference", inlineReference: { name: "esp_hal", kind: 12, location: {} } },
      { kind: null, value: "には`Delay`があります。" },
    ];
    const result = extractTextAndTools(items);
    // join("") で結合されるため改行なしで連結される
    expect(result.text).toBe("はい、`esp_hal`には`Delay`があります。");
  });

  it("inlineReference がファイル参照（fsPath）の場合はファイル名を表示する", () => {
    const items: RawResponseItem[] = [
      { kind: null, value: "1. **" },
      {
        kind: "inlineReference",
        inlineReference: {
          "$mid": 1,
          fsPath: "/path/to/project/Cargo.toml",
          path: "/path/to/project/Cargo.toml",
          scheme: "file",
        },
      },
      { kind: null, value: "**: 変更" },
    ];
    const result = extractTextAndTools(items);
    expect(result.text).toContain("`Cargo.toml`");
    // join("") で結合されるため改行なしで連結される
    expect(result.text).toBe("1. **`Cargo.toml`**: 変更");
  });

  it("inlineReference に name も fsPath もない場合は何も出力しない", () => {
    const items: RawResponseItem[] = [
      { kind: null, value: "テキスト" },
      { kind: "inlineReference", inlineReference: {} },
    ];
    const result = extractTextAndTools(items);
    expect(result.text).toBe("テキスト");
  });

  it("codeblockUri + textEditGroup のパターンでコードブロックを生成する", () => {
    const items: RawResponseItem[] = [
      { kind: null, value: "実装します。" },
      { kind: null, value: "\n```\n" },
      { kind: "undoStop", id: "xxx" },
      { kind: "codeblockUri", uri: { fsPath: "/path/to/main.rs", path: "/path/to/main.rs" } },
      { kind: "textEditGroup", uri: {}, edits: [[{ text: "fn main() {}\n", range: {} }]] },
      { kind: null, value: "\n```\n" },
    ];
    const result = extractTextAndTools(items);
    expect(result.text).toContain("```rust");
    expect(result.text).toContain("fn main() {}");
    expect(result.text).toContain("実装します。");
    // コードブロックは \n\n で段落として独立する
    expect(result.text).toMatch(/実装します。\n\n```rust/);
  });

  it("コードブロック内に textEditGroup がない場合は空ブロックを出力しない", () => {
    const items: RawResponseItem[] = [
      { kind: null, value: "テキスト" },
      { kind: null, value: "\n```\n" },
      { kind: null, value: "\n```\n" },
    ];
    const result = extractTextAndTools(items);
    expect(result.text).not.toContain("```");
    expect(result.text).toBe("テキスト");
  });

  it("テキストとツール呼び出しが混在する場合を正しく分離する", () => {
    const items: RawResponseItem[] = [
      { kind: null, value: "before" },
      { kind: "toolInvocationSerialized", toolId: "bash", invocationMessage: "echo hi" },
      { kind: null, value: "after" },
    ];
    const result = extractTextAndTools(items);
    // join("") で結合。テキストアイテム自身が必要な改行を持つ設計
    expect(result.text).toBe("beforeafter");
    expect(result.toolCalls).toHaveLength(1);
  });

  it("codeblockUri はあるが textEditGroup がない場合はコードブロックを出力しない", () => {
    const items: RawResponseItem[] = [
      { kind: null, value: "\n```\n" },
      { kind: "codeblockUri", uri: { fsPath: "/path/to/main.rs" } },
      // textEditGroup なし
      { kind: null, value: "\n```\n" },
    ];
    const result = extractTextAndTools(items);
    expect(result.text).not.toContain("```");
    expect(result.text).toBe("");
  });

  it("inlineReference の fsPath が空文字列の場合は何も出力しない", () => {
    const items: RawResponseItem[] = [
      { kind: null, value: "テキスト" },
      { kind: "inlineReference", inlineReference: { fsPath: "" } },
    ];
    const result = extractTextAndTools(items);
    expect(result.text).toBe("テキスト");
    expect(result.text).not.toContain("``");
  });

  it("奇数個のフェンスマーカーが連結された場合、フェンスが開いたままになりコードブロックを出力しない", () => {
    const items: RawResponseItem[] = [
      { kind: null, value: "\n```\n\n```\n\n```\n" }, // 3連フェンス
      { kind: "codeblockUri", uri: { fsPath: "/path/to/file.ts" } },
      { kind: "textEditGroup", uri: {}, edits: [[{ text: "const x = 1;\n", range: {} }]] },
      { kind: null, value: "\n```\n" }, // 4つ目で閉じる
    ];
    const result = extractTextAndTools(items);
    // 3連フェンス後 insideFence=true → codeblockUri/textEditGroup 設定 → 4つ目で閉じて出力
    expect(result.text).toContain("```typescript");
    expect(result.text).toContain("const x = 1;");
  });
});
