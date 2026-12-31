import type { Plugin } from "@opencode/plugin"

type ContextHook = Extract<Parameters<Plugin.Context["session"]["hook"]>[1], (event: never) => unknown>
type Message = Extract<Parameters<ContextHook>[0], { tools: unknown; messages: unknown }>["messages"][number]
type Part = Message["content"][number]

/** What OpenCode sends the parent session when a subagent stops. */
const REPORT = /(<background-result kind="subagent" sessionID="([^"]+)"[^>]*>)\n([\s\S]*?)\n<\/background-result>/g

function toolText(part: Part): string {
  if (part.type !== "tool-result") return ""
  const { value } = part.result
  if (typeof value === "string") return value
  if (!Array.isArray(value)) return ""
  return value.map((item: { text?: string }) => item.text ?? "").join("\n")
}

/**
 * Keeps one copy of each subagent result in a request. OpenCode sends every result to the parent by itself, and the
 * delegation tools can return the same text.
 */
export class Reports {
  private readonly received = new Map<string, Array<{ id: string; text: string }>>()

  /**
   * Shortens the reports that a tool result in the same request contains. OpenCode cuts long tool results, so a report
   * stays unless its whole text is there.
   */
  dedupe<M extends Message>(parentID: string, messages: M[]): M[] {
    const results = messages.flatMap((message) => (message.role === "tool" ? message.content.map(toolText) : []))
    const received: Array<{ id: string; text: string }> = []
    const shorten = (report: string, tag: string, id: string, body: string) => {
      const text = body.trim()
      if (text && results.some((result) => result.includes(id) && result.includes(text))) {
        return `${tag}\nA tool call already returned this result.\n</background-result>`
      }
      received.push({ id, text })
      return report
    }
    const kept = messages.map((message) => {
      if (message.role !== "user") return message
      const content = message.content.map((part) => {
        const text = part.type === "text" ? part.text.replace(REPORT, shorten) : undefined
        return part.type === "text" && text !== part.text ? { ...part, text } : part
      })
      return content.every((part, index) => part === message.content[index])
        ? message
        : Object.assign(Object.create(Object.getPrototypeOf(message)), message, { content })
    })
    this.received.set(parentID, received)
    return kept
  }

  /** Whether the parent's last request already held this result in full. */
  has(parentID: string, id: string, text: string): boolean {
    return text !== "" && (this.received.get(parentID) ?? []).some((report) => report.id === id && report.text === text.trim())
  }

  forget(sessionID: string): void {
    this.received.delete(sessionID)
  }
}
