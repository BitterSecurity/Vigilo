import { isAbsolute, resolve } from "node:path"
import { tool, type ToolDefinition } from "@opencode-ai/plugin"
import type { Plugin } from "@opencode/plugin"
import type { ToolSpec } from "../tools/spec"
import { withProjectDirectory } from "../shared/project-directory"

type ToolEditor = Parameters<Parameters<Plugin.Context["tool"]["transform"]>[0]>[0]
export type V2Tool = Parameters<ToolEditor["add"]>[0]
export type V2ToolContext = Parameters<V2Tool["execute"]>[1]

/** Registers a tool from the schema OpenCode 1 uses. Direct tools, because the prompts call them by name. */
export function defineTool<T>(
  name: string,
  spec: ToolSpec,
  execute: (args: T, context: V2ToolContext) => Promise<string>,
): V2Tool {
  const schema = tool.schema.object(spec.args)
  const { $schema: _, ...input } = tool.schema.toJSONSchema(schema, { io: "input" })
  return {
    name,
    description: spec.description,
    input,
    options: { codemode: false },
    execute: async (raw: unknown, context: V2ToolContext) => {
      const parsed = schema.safeParse(raw)
      if (!parsed.success) throw new Error(`Invalid arguments for ${name}: ${tool.schema.prettifyError(parsed.error)}`)
      return { content: await execute(parsed.data as T, context) }
    },
  } as unknown as V2Tool
}

/** Runs an OpenCode 1 tool that does not talk to the server. */
export function adaptTool(name: string, definition: ToolDefinition, directory: string): V2Tool {
  return defineTool<Record<string, unknown>>(name, definition, async (args, context) => {
    if (typeof args.filePath === "string" && !isAbsolute(args.filePath)) {
      args = { ...args, filePath: resolve(directory, args.filePath) }
    }
    const result = await withProjectDirectory(directory, () =>
      definition.execute(args as never, {
        sessionID: context.sessionID,
        messageID: context.messageID,
        agent: context.agent,
        directory,
        worktree: directory,
        abort: context.signal,
        metadata: () => {},
        ask: async () => {},
      } as never),
    )
    return typeof result === "string" ? result : (result as { output: string }).output
  })
}
