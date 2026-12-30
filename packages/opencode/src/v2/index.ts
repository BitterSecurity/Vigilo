import type { Plugin } from "@opencode/plugin"
import type { PluginInput } from "@opencode-ai/plugin"
import { loadBuiltinCommands } from "../features/builtin-commands"
import { getAllSkills } from "../features/opencode-skill-loader/skill-content"
import { SkillMcpManager } from "../features/skill-mcp-manager"
import { createRulesInjectorHook } from "../hooks"
import { loadVigiloConfig } from "../plugin-config"
import { log } from "../shared"
import { withProjectDirectory } from "../shared/project-directory"
import { builtinTools, createSkillMcpTool, foundryTools, startBackgroundCheck } from "../tools"
import { buildAgents, registerAgents } from "./agents"
import { createDelegationTools } from "./delegate"
import { packagedSkills, registerSkills } from "./skills"
import { Tasks } from "./tasks"
import { Todos, type Todo } from "./todos"
import { adaptTool, defineTool } from "./tools"

/** OpenCode 2 has its own version of these. */
const NATIVE_TOOLS = new Set(["glob", "grep", "skill", "slashcommand"])
/** These do one job and report back. */
const SUPPORT_AGENTS = new Set(["explorator", "speculator", "faber"])
const FILE_TOOLS = new Set(["read", "write", "edit"])

/** Orchestration tools change how an agent works, so only the agents written for them get them. */
export function canUse(tool: string, agent: string, isVigiloAgent: boolean): boolean {
  switch (tool) {
    case "delegate_task":
      return agent === "vigilo"
    case "call_vigilo_agent":
      return isVigiloAgent && agent !== "vigilo" && !SUPPORT_AGENTS.has(agent)
    case "background_output":
    case "background_cancel":
      return isVigiloAgent && !SUPPORT_AGENTS.has(agent)
    case "todowrite":
      return isVigiloAgent
    // delegate_task replaces it, and also loads the auditor's skills.
    case "subagent":
      return !isVigiloAgent
    default:
      return true
  }
}

export async function setup(ctx: Plugin.Context): Promise<() => Promise<void>> {
  const directory = ctx.location.directory
  const config = loadVigiloConfig(directory, ctx)
  const disabledHooks = new Set<string>(config.disabled_hooks ?? [])
  startBackgroundCheck()

  const { data: models } = await ctx.model.list()
  const availableModels = new Set(models.map((model) => `${model.providerID}/${model.id}`))
  const agents = await buildAgents(config, availableModels)
  await ctx.agent.transform((editor) => registerAgents(editor, agents))

  const skills = await packagedSkills(new Set(config.disabled_skills ?? []))
  let renamedSkills = new Map<string, string>()
  await ctx.skill.transform((editor) => {
    renamedSkills = registerSkills(editor, skills)
  })

  await ctx.command.transform((editor) => {
    for (const [name, command] of Object.entries(loadBuiltinCommands(config.disabled_commands))) {
      editor.add({
        name,
        description: command.description,
        execute: async ({ sessionID, prompt, delivery }) => {
          const session = await ctx.session.get({ sessionID })
          if (agents.has("vigilo") && !agents.has(session.agent ?? "")) {
            await ctx.session.switchAgent({ sessionID, agent: "vigilo" })
          }
          await ctx.session.prompt({
            ...prompt,
            // The template moves the text, so positions of file mentions no longer match.
            files: prompt.files?.map(({ mention: _, ...file }) => file),
            agents: prompt.agents?.map(({ mention: _, ...agent }) => agent),
            sessionID,
            delivery,
            text: (command.template ?? "").replaceAll("$ARGUMENTS", () => prompt.text),
          } as Parameters<typeof ctx.session.prompt>[0])
        },
      })
    }
  })

  const tasks = new Tasks(ctx, config.background_task)
  const todos = new Todos(ctx.storage)
  const skillMcp = new SkillMcpManager()
  const loadedSkills = await withProjectDirectory(directory, getAllSkills)
  const portable = Object.entries({ ...builtinTools, ...foundryTools }).filter(([name]) => !NATIVE_TOOLS.has(name))
  const tools = [
    ...portable.map(([name, definition]) => adaptTool(name, definition, directory)),
    ...createDelegationTools(ctx, tasks, availableModels, (id) => renamedSkills.get(id) ?? id),
    defineTool<{ todos: Todo[] }>("todowrite", todos.spec, (args, context) => todos.write(context.sessionID, args.todos)),
  ]
  // Skills can bring their own MCP servers. The connection belongs to the calling session.
  const skillMcpTool = (sessionID: string) =>
    createSkillMcpTool({ manager: skillMcp, getLoadedSkills: () => loadedSkills, getSessionID: () => sessionID })
  if (loadedSkills.some((skill) => skill.mcpConfig)) {
    tools.push(
      defineTool("skill_mcp", skillMcpTool(""), async (args, context) =>
        String(await skillMcpTool(context.sessionID).execute(args as never, context as never)),
      ),
    )
  }
  await ctx.tool.transform((editor) => {
    for (const tool of tools) editor.add(tool)
  })

  await ctx.tool.hook("execute.before", (event) => {
    if (!canUse(event.tool, event.agent, agents.has(event.agent))) {
      throw new Error(`The ${event.agent} agent cannot use ${event.tool}.`)
    }
    if (event.tool === "skill" && agents.has(event.agent)) {
      const input = event.input as { id: string }
      event.input = { ...input, id: renamedSkills.get(input.id) ?? input.id }
    }
  })

  await ctx.session.hook("context", (event) => {
    for (const name of Object.keys(event.tools)) {
      if (!canUse(name, event.agent, agents.has(event.agent))) delete event.tools[name]
    }
    event.messages = event.messages.map((message) => {
      if (message.role !== "user") return message
      const content = message.content.map((part) => {
        const text = part.type === "text" ? tasks.shorten(part.text) : undefined
        return text === undefined ? part : { ...part, text }
      })
      return Object.assign(Object.create(Object.getPrototypeOf(message)), message, { content })
    }) as typeof event.messages
    const options = agents.get(event.agent)?.options
    if (options?.temperature !== undefined) event.options.temperature = options.temperature
    if (options?.topP !== undefined) event.options.topP = options.topP
  })

  // The hook reads only the directory from OpenCode 1's plugin input.
  const rules = disabledHooks.has("rules-injector")
    ? undefined
    : createRulesInjectorHook({ directory, client: {} } as unknown as PluginInput)
  if (rules) {
    await ctx.tool.hook("execute.after", async (event) => {
      const path = (event.input as { path?: unknown } | undefined)?.path
      if (event.status !== "completed" || !FILE_TOOLS.has(event.tool) || typeof path !== "string") return
      const added = { title: path, output: "", metadata: undefined }
      await rules["tool.execute.after"]({ tool: event.tool, sessionID: event.sessionID, callID: event.id }, added)
      if (!added.output) return
      const content = event.result.content
      event.result = {
        ...event.result,
        content:
          typeof content === "string"
            ? content + added.output
            : [...(content ?? []), { type: "text" as const, text: added.output }],
      }
    })
  }

  if (!disabledHooks.has("todo-continuation-enforcer")) {
    await ctx.session.hook("experimental.idle", async (event) => {
      if (event.background.length > 0) return
      const text = await todos.nudge(event.sessionID)
      if (text) await ctx.session.synthetic({ sessionID: event.sessionID, text, description: "Open to-dos remain" })
    })
  }

  const events = new AbortController()
  void (async () => {
    for await (const event of ctx.event.subscribe({
      types: ["session.deleted", "session.compaction.ended"],
      signal: events.signal,
    })) {
      const { sessionID } = event.data
      if (event.type === "session.compaction.ended") {
        await rules?.event({ event: { type: "session.compacted", properties: { sessionID } } })
        continue
      }
      tasks.forget(sessionID)
      await rules?.event({ event: { type: "session.deleted", properties: { info: { id: sessionID } } } })
      await Promise.all([todos.forget(sessionID), skillMcp.disconnectSession(sessionID)])
    }
  })().catch((error) => {
    if (!events.signal.aborted) log("[vigilo] Event stream failed", { error: String(error) })
  })

  return async () => {
    events.abort()
    tasks.dispose()
    await skillMcp.disconnectAll()
  }
}
