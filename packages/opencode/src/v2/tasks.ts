import type { Plugin } from "@opencode/plugin"
import type { BackgroundTaskConfig } from "../config/schema"
import { ConcurrencyManager } from "../features/background-agent/concurrency"
import type { V2ToolContext } from "./tools"

type Context = Pick<Plugin.Context, "session" | "tool">

export type TaskStatus = "running" | "completed" | "error" | "cancelled"

export interface Task {
  /** The child session's ID, so results can still be read after a restart. */
  id: string
  parentID: string
  agent: string
  description: string
  status: TaskStatus
  createdAt: number
  completedAt?: number
  error?: string
  /** Settles when the child stops. Never rejects. */
  done: Promise<void>
}

export interface TaskInput {
  id: string
  agent: string
  description: string
  prompt: string
  /** Background tasks with the same model share a concurrency limit. */
  model?: string
}

export function taskDuration(task: Task): string {
  const seconds = Math.floor(((task.completedAt ?? Date.now()) - task.createdAt) / 1000)
  const minutes = Math.floor(seconds / 60)
  const hours = Math.floor(minutes / 60)
  if (hours > 0) return `${hours}h ${minutes % 60}m ${seconds % 60}s`
  return minutes > 0 ? `${minutes}m ${seconds % 60}s` : `${seconds}s`
}

/**
 * Runs child sessions through OpenCode's own subagent tool, so OpenCode tracks them, checks permissions and sends the
 * parent each result.
 */
export class Tasks {
  private readonly tasks = new Map<string, Task>()
  private readonly delivered = new Set<string>()
  private readonly slots: ConcurrencyManager

  constructor(
    private readonly ctx: Context,
    config?: BackgroundTaskConfig,
  ) {
    this.slots = new ConcurrencyManager(config)
  }

  get(id: string): Task | undefined {
    return this.tasks.get(id)
  }

  running(parentID: string): Task[] {
    return [...this.tasks.values()].filter((task) => task.parentID === parentID && task.status === "running")
  }

  forget(sessionID: string): void {
    this.delivered.delete(sessionID)
    for (const task of this.tasks.values()) {
      if (task.id === sessionID || task.parentID === sessionID) this.tasks.delete(task.id)
    }
  }

  dispose(): void {
    this.slots.clear()
  }

  /** Runs a task to the end. Stopping the tool call stops the child session. */
  async run(input: TaskInput, context: V2ToolContext): Promise<Task> {
    const task = await this.start(input, context)
    const stop = () => void this.cancel(task).catch(() => {})
    context.signal.addEventListener("abort", stop, { once: true })
    if (context.signal.aborted) stop()
    await task.done
    context.signal.removeEventListener("abort", stop)
    if (task.status === "completed") this.delivered.add(task.id)
    return task
  }

  /** Starts a task and returns. Waits first when too many tasks already use the model. */
  async launch(input: TaskInput, context: V2ToolContext): Promise<Task> {
    const slot = input.model ?? "default"
    await this.slots.acquire(slot)
    try {
      context.signal.throwIfAborted()
      const task = await this.start(input, context)
      void task.done.then(() => this.slots.release(slot))
      return task
    } catch (error) {
      this.slots.release(slot)
      throw error
    }
  }

  async waitFor(task: Task, timeout: number): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined
    await Promise.race([task.done, new Promise((resolve) => (timer = setTimeout(resolve, timeout)))])
    clearTimeout(timer)
  }

  async cancel(task: Task): Promise<void> {
    if (task.status !== "running") return
    this.settle(task, "cancelled")
    await this.ctx.session.interrupt({ sessionID: task.id, resume: false })
  }

  /** The child's text since it was last prompted. */
  async output(id: string): Promise<string> {
    const messages = await this.ctx.session.context({ sessionID: id })
    const start = messages.findLastIndex((message) => message.type === "user") + 1
    return messages
      .slice(start)
      .flatMap((message) => (message.type === "assistant" ? message.content : []))
      .flatMap((part) => (part.type === "text" && part.text.trim() ? [part.text] : []))
      .join("\n\n")
  }

  /** OpenCode also reports results the tool call already returned. Returns the shortened report, or undefined. */
  shorten(report: string): string | undefined {
    const [, tag, id] = report.match(/^(<background-result kind="subagent" sessionID="([^"]+)"[^>]*>)/) ?? []
    return tag && this.delivered.has(id) ? `${tag}\nThe tool call already returned this result.\n</background-result>` : undefined
  }

  /** Sends a prompt to a child session, which joins its current work if it is still running. */
  async send(input: Omit<TaskInput, "model">, context: V2ToolContext): Promise<void> {
    const subagent = (await this.ctx.tool.list()).find((tool) => tool.id === "subagent")
    if (!subagent) throw new Error("OpenCode's subagent tool is not available.")
    await subagent.execute(
      { sessionID: input.id, agent: input.agent, description: input.description, prompt: input.prompt } as never,
      context,
    )
  }

  private async start(input: TaskInput, context: V2ToolContext): Promise<Task> {
    this.delivered.delete(input.id)
    await this.send(input, context)
    const task: Task = {
      id: input.id,
      parentID: context.sessionID,
      agent: input.agent,
      description: input.description,
      status: "running",
      createdAt: Date.now(),
      done: Promise.resolve(),
    }
    task.done = this.follow(task)
    this.tasks.set(task.id, task)
    return task
  }

  private async follow(task: Task): Promise<void> {
    try {
      await this.ctx.session.wait({ sessionID: task.id })
      if (task.status !== "running") return
      const { outcome } = await this.ctx.session.get({ sessionID: task.id })
      if (outcome === "interrupted") return this.settle(task, "cancelled")
      const messages = await this.ctx.session.context({ sessionID: task.id })
      const failure = messages.findLast((message) => message.type === "assistant")?.error
      if (outcome === "failed" || failure) this.settle(task, "error", failure?.message ?? "The session failed.")
      else this.settle(task, "completed")
    } catch (error) {
      if (task.status === "running") this.settle(task, "error", error instanceof Error ? error.message : String(error))
    }
  }

  private settle(task: Task, status: TaskStatus, error?: string): void {
    task.status = status
    task.error = error
    task.completedAt = Date.now()
  }
}
