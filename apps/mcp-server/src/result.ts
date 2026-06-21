/**
 * Build a tool result from an already-validated core object.
 *
 * The result is constructed *literally* — `structuredContent` is the parsed
 * object passed in, and `content` is a single text block. It deliberately:
 *   - does NOT spread its argument (so nothing extra can leak in),
 *   - does NOT add `_meta`,
 *   - does NOT add any other key.
 *
 * This is the single choke point that enforces the MCP-06 security boundary:
 * every host-visible payload is shaped exactly `{ structuredContent, content }`
 * and derived only from `Schema.parse(coreOutput)`.
 */
export interface ToolResult {
  structuredContent: Record<string, unknown>;
  content: { type: "text"; text: string }[];
  // CallToolResult carries an open index signature; declare it so the literal
  // is assignable to the SDK's handler return type. We never WRITE extra keys
  // (the object literal below is closed), so nothing can leak through it.
  [k: string]: unknown;
}

export function toToolResult(
  structuredContent: Record<string, unknown>,
  text: string,
): ToolResult {
  return {
    structuredContent,
    content: [{ type: "text" as const, text }],
  };
}
