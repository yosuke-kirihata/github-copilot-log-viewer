import { md } from "../shared/markdown";

/**
 * Safe markdown renderer. The md() function HTML-escapes all input before
 * applying transformations, only injecting its own static HTML tags.
 * Link URLs are validated to http(s) only. No user-supplied HTML passthrough.
 * Data source is local VS Code session files only — no external input.
 */
export function Markdown({ text }: { text: string }) {
  // The md() function sanitizes input: HTML-escapes first, then injects only
  // controlled static tags. This is safe for local-only session file content.
  const safeHtml = md(text);
  return (
    // eslint-disable-next-line react/no-danger
    <div className="markdown" dangerouslySetInnerHTML={{ __html: safeHtml }} />
  );
}
