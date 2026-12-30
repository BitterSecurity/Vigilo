import { describe, expect, test } from "bun:test"
import { Tasks, type TaskInput } from "./tasks"
import type { V2ToolContext } from "./tools"

type Child = { outcome?: string; error?: string; finish: () => void; ended: Promise<void> }

function fakeOpenCode() {
  const children = new Map<string, Child>()
  const started: string[] = []
  const child = (id: string) => {
    let finish = () => {}
    const ended = new Promise<void>((resolve) => (finish = resolve))
    return { outcome: "succeeded", finish, ended } as Child
  }
  const ctx = {
    tool: {
      list: async () => [
        {
          id: "subagent",
          execute: async ({ sessionID }: { sessionID: string }) => {
            started.push(sessionID)
            children.set(sessionID, child(sessionID))
          },
        },
      ],
    },
    session: {
      wait: ({ sessionID }: { sessionID: string }) => children.get(sessionID)!.ended,
      get: async ({ sessionID }: { sessionID: string }) => ({ outcome: children.get(sessionID)!.outcome }),
      context: async ({ sessionID }: { sessionID: string }) => {
        const { error } = children.get(sessionID)!
        return [
          { type: "assistant", content: [{ type: "text", text: "earlier answer" }] },
          { type: "user" },
          { type: "assistant", content: [{ type: "text", text: "part one" }], ...(error ? { error: { message: error } } : {}) },
          { type: "assistant", content: [{ type: "reasoning", text: "hidden" }, { type: "text", text: "part two" }] },
        ].slice(0, error ? 3 : 4)
      },
      interrupt: async ({ sessionID }: { sessionID: string }) => {
        const target = children.get(sessionID)!
        target.outcome = "interrupted"
        target.finish()
      },
    },
  }
  return { ctx: ctx as unknown as ConstructorParameters<typeof Tasks>[0], children, started }
}

const context = (signal = new AbortController().signal) => ({ sessionID: "parent", signal }) as unknown as V2ToolContext
const input = (id: string, model = "p/m"): TaskInput => ({ id, agent: "logic-auditor", description: id, prompt: "x", model })
const tick = () => new Promise((resolve) => setTimeout(resolve, 5))

describe("Tasks", () => {
  test("background tasks wait for a free slot of the same model only", async () => {
    const { ctx, children, started } = fakeOpenCode()
    const tasks = new Tasks(ctx, { defaultConcurrency: 1 })
    await tasks.launch(input("a"), context())
    const second = tasks.launch(input("b"), context())
    await tasks.launch(input("c", "p/other"), context())
    await tick()
    expect(started).toEqual(["a", "c"])

    children.get("a")!.finish()
    await second
    expect(started).toEqual(["a", "c", "b"])
  })

  test("a call stopped while waiting never starts its task and frees the slot", async () => {
    const { ctx, children, started } = fakeOpenCode()
    const tasks = new Tasks(ctx, { defaultConcurrency: 1 })
    await tasks.launch(input("a"), context())
    const stop = new AbortController()
    const stopped = tasks.launch(input("b"), context(stop.signal))
    const third = tasks.launch(input("c"), context())
    stop.abort()
    children.get("a")!.finish()

    await expect(stopped).rejects.toThrow()
    await third
    expect(started).toEqual(["a", "c"])
  })

  test("stopping a foreground call stops the child", async () => {
    const { ctx, children } = fakeOpenCode()
    const tasks = new Tasks(ctx)
    const stop = new AbortController()
    const run = tasks.run(input("a"), context(stop.signal))
    await tick()
    stop.abort()
    expect((await run).status).toBe("cancelled")
    expect(children.get("a")!.outcome).toBe("interrupted")
  })

  test("reports a failed child with its error", async () => {
    const { ctx, children } = fakeOpenCode()
    const tasks = new Tasks(ctx)
    const run = tasks.run(input("a"), context())
    await tick()
    Object.assign(children.get("a")!, { outcome: "failed", error: "quota exceeded" })
    children.get("a")!.finish()
    expect(await run).toMatchObject({ status: "error", error: "quota exceeded" })
  })

  test("output holds only the text since the last prompt", async () => {
    const { ctx, children } = fakeOpenCode()
    const tasks = new Tasks(ctx)
    const run = tasks.run(input("a"), context())
    await tick()
    children.get("a")!.finish()
    await run
    expect(await tasks.output("a")).toBe("part one\n\npart two")
  })

  test("shortens only reports whose result was already returned", async () => {
    const { ctx, children } = fakeOpenCode()
    const tasks = new Tasks(ctx)
    const report = (id: string) => `<background-result kind="subagent" sessionID="${id}" state="completed">\nlong\n</background-result>`
    const run = tasks.run(input("a"), context())
    await tasks.launch(input("b"), context())
    children.get("a")!.finish()
    children.get("b")!.finish()
    await run
    expect(tasks.shorten(report("a"))).not.toContain("long")
    expect(tasks.shorten(report("b"))).toBeUndefined()
    expect(tasks.shorten("a normal message")).toBeUndefined()
  })
})
