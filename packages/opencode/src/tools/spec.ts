import type { tool } from "@opencode-ai/plugin"

/** The part of a tool that both OpenCode versions share. */
export interface ToolSpec {
  description: string
  args: Parameters<typeof tool.schema.object>[0] & {}
}
