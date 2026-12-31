import type { Plugin } from "@opencode/plugin"
import { AUDITOR_SKILL_MAPPING } from "../agents/auditors/constants"
import { findByNameCaseInsensitive } from "../shared"
import {
  AUDIT_CATEGORIES,
  AUDIT_CATEGORY_PROMPT_APPENDS,
} from "../tools/delegate-task/constants"
import { buildSystemContent, delegateTaskSpec } from "../tools/delegate-task/tools"
import type { DelegateTaskArgs } from "../tools/delegate-task/types"
import { backgroundCancelSpec, backgroundOutputSpec } from "../tools/background-task/tools"
import type { BackgroundCancelArgs, BackgroundOutputArgs } from "../tools/background-task/types"
import { ALLOWED_AGENTS } from "../tools/call-vigilo-agent/constants"
import { callVigiloAgentSpec } from "../tools/call-vigilo-agent/tools"
import type { CallVigiloAgentArgs } from "../tools/call-vigilo-agent/types"
import { parseModel } from "./agents"
import type { Reports } from "./reports"
import { taskDuration, type Task, type Tasks } from "./tasks"
import { defineTool, type V2Tool, type V2ToolContext } from "./tools"

type Context = Plugin.Context
type ModelRef = { providerID: string; id: string; variant?: string }

const MAX_WAIT_MS = 600_000
/** Runs category tasks, which choose a model instead of a specialist. */
const CATEGORY_AGENT = "general"
const ALREADY_RECEIVED = "You already received this result in the <background-result> message with this session ID."

interface Request {
  agent: string
  description: string
  prompt: string
  background: boolean
  system?: string
  model?: ModelRef
}

const modelKey = (model: ModelRef | undefined) => model && `${model.providerID}/${model.id}`

function report(task: Task, output: string): string {
  if (task.status === "cancelled") return `Task cancelled.\n\nSession ID: ${task.id}`
  if (task.status === "error") {
    return `Task failed: ${task.error}\n\nAgent: ${task.agent}\nSession ID: ${task.id}\n\nTo retry: session_id="${task.id}"`
  }
  return `Task completed in ${taskDuration(task)}.

Agent: ${task.agent}
Session ID: ${task.id}

---

${output || "(No text output)"}

---
To continue this session: session_id="${task.id}"`
}

export function createDelegationTools(
  ctx: Context,
  tasks: Tasks,
  reports: Reports,
  availableModels: Set<string>,
  skillID: (name: string) => string,
): V2Tool[] {
  async function resolveSkills(names: string[]): Promise<{ content?: string; missing: string[]; available: string[] }> {
    if (names.length === 0) return { missing: [], available: [] }
    const { data: skills } = await ctx.skill.list()
    const found = names.map((name) => skills.find((skill) => skill.id === skillID(name)))
    return {
      content: found.flatMap((skill) => (skill ? [skill.content] : [])).join("\n\n") || undefined,
      missing: names.filter((_, index) => !found[index]),
      available: skills.map((skill) => skill.id),
    }
  }

  async function finish(task: Task): Promise<string> {
    if (task.status !== "completed") return report(task, "")
    const output = await tasks.output(task.id)
    return report(task, reports.has(task.parentID, task.id, output) ? ALREADY_RECEIVED : output)
  }

  async function start(request: Request, context: V2ToolContext): Promise<string> {
    const [parent, { data: agents }] = await Promise.all([ctx.session.get({ sessionID: context.sessionID }), ctx.agent.list()])
    const agent = findByNameCaseInsensitive(agents.map((info) => ({ ...info, name: info.id as string })), request.agent)
    if (!agent || agent.mode === "primary") {
      const available = agents.filter((info) => info.mode !== "primary" && !info.hidden).map((info) => info.id)
      return agent
        ? `Cannot call primary agent "${agent.name}". Available agents: ${available.join(", ")}`
        : `Unknown agent: "${request.agent}". Available agents: ${available.join(", ")}`
    }

    // A session created here does not inherit the parent's model by itself.
    const model = request.model ?? agent.model ?? parent.model
    const child = await ctx.session.create({
      parentID: context.sessionID,
      title: request.description,
      agent: agent.name,
      location: { directory: parent.location.directory },
      ...(model ? { model } : {}),
    })
    if (request.system) {
      await ctx.session.instructions.entry.put({ sessionID: child.id, key: "vigilo-task", value: request.system })
    }
    const input = {
      id: child.id,
      agent: agent.name,
      description: request.description,
      prompt: request.prompt,
      model: modelKey(model),
    }
    if (!request.background) return finish(await tasks.run(input, context))

    const task = await tasks.launch(input, context)
    return `Background task launched.

Task ID: ${task.id}
Description: ${task.description}
Agent: ${task.agent}

You will receive the result when it finishes. Do not poll.
To continue this session: session_id="${task.id}"`
  }

  async function resume(
    args: { session_id: string; description: string; prompt: string; run_in_background: boolean },
    context: V2ToolContext,
  ): Promise<string> {
    const child = await ctx.session.get({ sessionID: args.session_id }).catch(() => undefined)
    if (!child || child.parentID !== context.sessionID) {
      return `Session "${args.session_id}" is not a task of this session. Start a new task without session_id.`
    }
    const input = {
      id: child.id,
      agent: child.agent ?? "general",
      description: args.description,
      prompt: args.prompt,
      model: modelKey(child.model),
    }
    if (tasks.get(child.id)?.status === "running") {
      await tasks.send(input, context)
      return `The task is still running. Your message was added to it.\n\nTask ID: ${child.id}`
    }
    if (!args.run_in_background) return finish(await tasks.run(input, context))
    const task = await tasks.launch(input, context)
    return `Background task continued.\n\nTask ID: ${task.id}\nAgent: ${task.agent}`
  }

  return [
    defineTool<DelegateTaskArgs>("delegate_task", delegateTaskSpec(), async (args, context) => {
      if (args.session_id) return resume({ ...args, session_id: args.session_id }, context)
      if (args.category && args.subagent_type) {
        return "Invalid arguments: 'category' and 'subagent_type' are mutually exclusive. Use one or the other."
      }
      const category = args.category ? AUDIT_CATEGORIES[args.category] : undefined
      if (args.category && !category) {
        return `Unknown category: "${args.category}". Available: ${Object.keys(AUDIT_CATEGORIES).join(", ")}`
      }
      const agent = args.subagent_type?.trim() || (category && CATEGORY_AGENT)
      if (!agent) return "Invalid arguments: Either 'category' or 'subagent_type' is required."

      const names = args.load_skills.length > 0 ? args.load_skills : (AUDITOR_SKILL_MAPPING[agent.toLowerCase()] ?? [])
      const skills = await resolveSkills(names)
      if (args.load_skills.length > 0 && skills.missing.length > 0) {
        return `Skills not found: ${skills.missing.join(", ")}. Available: ${skills.available.join(", ")}`
      }
      return start(
        {
          agent,
          description: args.description,
          prompt: args.prompt,
          background: args.run_in_background,
          system: buildSystemContent({
            skillContent: skills.content,
            categoryPromptAppend: args.category && AUDIT_CATEGORY_PROMPT_APPENDS[args.category],
          }),
          model: category?.model && availableModels.has(category.model) ? parseModel(category.model) : undefined,
        },
        context,
      )
    }),

    defineTool<CallVigiloAgentArgs>("call_vigilo_agent", callVigiloAgentSpec(), async (args, context) => {
      const agent = args.subagent_type.toLowerCase()
      if (!(ALLOWED_AGENTS as readonly string[]).includes(agent)) {
        return `Invalid agent type "${args.subagent_type}". Only ${ALLOWED_AGENTS.join(", ")} are allowed.`
      }
      if (args.session_id) return resume({ ...args, session_id: args.session_id }, context)
      return start(
        { agent, description: args.description, prompt: args.prompt, background: args.run_in_background },
        context,
      )
    }),

    defineTool<BackgroundOutputArgs>("background_output", backgroundOutputSpec, async (args, context) => {
      const task = tasks.get(args.task_id)
      if (!task) {
        // Started before a restart: the session still has the answer.
        const child = await ctx.session.get({ sessionID: args.task_id }).catch(() => undefined)
        if (!child || child.parentID !== context.sessionID) return `Task not found: ${args.task_id}`
        const output = await tasks.output(child.id)
        if (reports.has(context.sessionID, child.id, output)) return ALREADY_RECEIVED
        return `Session ID: ${child.id}\n\n---\n\n${output || "(No text output)"}`
      }
      if (task.parentID !== context.sessionID) return `Task not found: ${args.task_id}`
      if (args.block) await tasks.waitFor(task, Math.min(args.timeout ?? 60_000, MAX_WAIT_MS))
      if (task.status === "running") {
        return `Task is still running.

Task ID: ${task.id}
Description: ${task.description}
Agent: ${task.agent}
Duration: ${taskDuration(task)}

You will receive the result when it finishes. Do not poll.`
      }
      return finish(task)
    }),

    defineTool<BackgroundCancelArgs>("background_cancel", backgroundCancelSpec, async (args, context) => {
      const active = tasks.running(context.sessionID)
      const targets = args.all ? active : active.filter((task) => task.id === args.taskId)
      if (targets.length === 0) {
        return args.all || args.taskId
          ? "No running task to cancel."
          : "Invalid arguments: Provide a taskId, or set all=true to cancel all tasks."
      }
      await Promise.all(targets.map((task) => tasks.cancel(task)))
      return `Cancelled ${targets.length} task${targets.length === 1 ? "" : "s"}:\n${targets
        .map((task) => `- \`${task.id}\`: ${task.description}`)
        .join("\n")}\n\nTo continue one, call delegate_task with its session_id.`
    }),
  ]
}
