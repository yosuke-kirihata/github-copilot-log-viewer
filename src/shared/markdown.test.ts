import { describe, expect, it } from "bun:test";
import { md } from "./markdown.ts";

describe("md()", () => {
  it("空文字列はそのまま返す", () => {
    expect(md("")).toBe("");
  });

  it("HTMLタグをエスケープする", () => {
    const result = md("<script>alert(1)</script>");
    expect(result).not.toContain("<script>");
    expect(result).toContain("&lt;script&gt;");
  });

  it("& をエスケープする", () => {
    const result = md("foo & bar");
    expect(result).toContain("&amp;");
  });

  it("fencedコードブロックをレンダリングする", () => {
    const result = md("```js\nconsole.log('hi')\n```");
    expect(result).toContain("<pre><code");
    expect(result).toContain("class=\"lang-js\"");
  });

  it("インラインコードをレンダリングする", () => {
    expect(md("`foo`")).toContain("<code>foo</code>");
  });

  it("見出しをレンダリングする", () => {
    expect(md("# H1")).toContain("<h1>H1</h1>");
    expect(md("## H2")).toContain("<h2>H2</h2>");
    expect(md("### H3")).toContain("<h3>H3</h3>");
  });

  it("太字・斜体をレンダリングする", () => {
    expect(md("**bold**")).toContain("<strong>bold</strong>");
    expect(md("*italic*")).toContain("<em>italic</em>");
  });

  it("http(s)リンクをそのまま許可する", () => {
    const result = md("[example](https://example.com)");
    expect(result).toContain('href="https://example.com"');
    expect(result).toContain("target=\"_blank\"");
  });

  it("javascript:スキームを # に変換する（XSS対策）", () => {
    const result = md("[click](javascript:alert(1))");
    expect(result).not.toContain("javascript:");
    expect(result).toContain('href="#"');
  });

  it("data:スキームを # に変換する（XSS対策）", () => {
    const result = md("[x](data:text/html,<h1>test</h1>)");
    expect(result).not.toContain("data:");
    expect(result).toContain('href="#"');
  });

  it("httpリンクを許可する", () => {
    const result = md("[link](http://example.com)");
    expect(result).toContain('href="http://example.com"');
  });

  it("箇条書きリストをレンダリングする", () => {
    const result = md("- foo\n- bar");
    expect(result).toContain("<ul>");
    expect(result).toContain("<li>foo</li>");
    expect(result).toContain("<li>bar</li>");
  });

  it("段落を<p>タグで囲む", () => {
    const result = md("hello\n\nworld");
    expect(result).toContain("<p>hello</p>");
    expect(result).toContain("<p>world</p>");
  });

  it("空の段落を生成しない（先頭・末尾の \\n\\n を無視する）", () => {
    const result = md("\n\nhello\n\n");
    expect(result).not.toContain("<p></p>");
    expect(result).toContain("<p>hello</p>");
  });

  it("連続する \\n\\n が複数あっても空の <p> を生成しない", () => {
    const result = md("hello\n\n\n\nworld");
    expect(result).not.toContain("<p></p>");
    expect(result).toContain("<p>hello</p>");
    expect(result).toContain("<p>world</p>");
  });
});
