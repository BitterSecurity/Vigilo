import type { Plugin } from "@opencode/plugin"
import { tool } from "@opencode-ai/plugin"
import type { ToolSpec } from "../tools/spec"
import { TODO_CONTINUATION_PROMPT } from "../hooks/todo-continuation-enforcer"

export interface Todo {
  content: string
  status: "pending" | "in_progress" | "completed" | "cancelled"
  priority?: "high" | "medium" | "low"
}

const isOpen = (todo: Todo) => todo.status === "pending" || todo.status === "in_progress"
const MARKS: Record<Todo["status"], string> = { pending: " ", in_progress: "~", completed: "x", cancelled: "-" }

/** The to-do list Vigilo's workflow relies on. OpenCode 2 has no built-in one. */
export class Todos {
  private readonly nudged = new Map<string, string>()

  constructor(private readonly storage: Plugin.Context["storage"]) {}

  readonly spec: ToolSpec = {
    description:
      "Create or update the to-do list for this session. Always send the complete list. Keep one item in_progress at a time and mark items completed as soon as they are done.",
    args: {
      todos: tool.schema.array(
        tool.schema.object({
          content: tool.schema.string().describe("What needs to be done"),
          status: tool.schema.enum(["pending", "in_progress", "completed", "cancelled"]),
          priority: tool.schema.enum(["high", "medium", "low"]).optional(),
        }),
      ),
    },
  }

  async write(sessionID: string, todos: Todo[]): Promise<string> {
    await this.storage.set(`todos/${sessionID}`, todos as never)
    const open = todos.filter(isOpen).length
    return [`${open} of ${todos.length} remaining`, ...todos.map((todo) => `[${MARKS[todo.status]}] ${todo.content}`)].join("\n")
  }

  async forget(sessionID: string): Promise<void> {
    this.nudged.delete(sessionID)
    await this.storage.remove(`todos/${sessionID}`)
  }

  /** What to say to a session that stops with open items, once per state of the list so it cannot loop. */
  async nudge(sessionID: string): Promise<string | undefined> {
    const todos = ((await this.storage.get(`todos/${sessionID}`)) ?? []) as unknown as Todo[]
    const open = todos.filter(isOpen).length
    if (open === 0) return undefined
    const state = JSON.stringify(todos)
    if (this.nudged.get(sessionID) === state) return undefined
    this.nudged.set(sessionID, state)
    return `${TODO_CONTINUATION_PROMPT}\n\n[Status: ${todos.length - open}/${todos.length} completed, ${open} remaining]`
  }
}
