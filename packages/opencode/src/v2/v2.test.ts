import { describe, expect, test } from "bun:test"
import { buildAgents, registerAgents, toPermissions } from "./agents"
import { canUse } from "./index"
import { packagedSkills, registerSkills } from "./skills"
import { Todos, type Todo } from "./todos"

type Editor = Parameters<typeof registerSkills>[0]

function skillEditor(existing: Array<{ id: string; path: string }>) {
  const skills = new Map<string, { id: string; path: string }>(existing.map((skill) => [skill.id, skill]))
  const editor = { get: (id: string) => skills.get(id), add: (skill: { id: string; path: string }) => skills.set(skill.id, skill) }
  return { skills, editor: editor as unknown as Editor }
}

describe("agents", () => {
  test("get a model only when it is available or chosen by the user", async () => {
    const agents = await buildAgents(
      { auditors: { "logic-auditor": { model: "custom/unlisted" } } },
      new Set(["anthropic/claude-opus-4-6"]),
    )
    expect(agents.get("vigilo")?.model).toEqual({ providerID: "anthropic", id: "claude-opus-4-6" })
    expect(agents.get("logic-auditor")?.model).toEqual({ providerID: "custom", id: "unlisted" })
    expect(agents.get("oracle-auditor")?.model).toBeUndefined()
  })

  test("without any model all agents use the session's model", async () => {
    const agents = await buildAgents({ disabled_auditors: ["token-auditor"] }, new Set())
    expect(agents.size).toBe(12)
    expect([...agents.values()].filter((agent) => agent.model)).toEqual([])
  })

  test("keep the default agent's rules, with their own last", async () => {
    const infos = new Map<string, Record<string, unknown>>([["build", { permissions: [{ action: "shell", resource: "*", effect: "ask" }] }]])
    registerAgents(
      {
        get: (id: string) => infos.get(id),
        update: (id: string, edit: (info: Record<string, unknown>) => void) => {
          infos.set(id, infos.get(id) ?? {})
          edit(infos.get(id)!)
        },
        default: () => {},
      } as unknown as Parameters<typeof registerAgents>[0],
      await buildAgents({ auditors: { "logic-auditor": { permission: { bash: { "forge *": "allow" } } } } }, new Set()),
    )
    const rules = infos.get("logic-auditor")!.permissions as unknown[]
    expect(rules[0]).toEqual({ action: "shell", resource: "*", effect: "ask" })
    expect(rules.at(-1)).toEqual({ action: "shell", resource: "forge *", effect: "allow" })
  })

  test("translate OpenCode 1 permission names", () => {
    expect(toPermissions({ tools: { task: false, edit: true }, permission: { bash: "deny" } })).toEqual([
      { action: "subagent", resource: "*", effect: "deny" },
      { action: "shell", resource: "*", effect: "deny" },
    ])
  })
})

test("only the agents written for them get the orchestration tools", () => {
  const usable = (agent: string, own = true) =>
    ["delegate_task", "call_vigilo_agent", "background_output", "todowrite", "subagent", "read"].filter((tool) => canUse(tool, agent, own))
  expect(usable("vigilo")).toEqual(["delegate_task", "background_output", "todowrite", "read"])
  expect(usable("logic-auditor")).toEqual(["call_vigilo_agent", "background_output", "todowrite", "read"])
  expect(usable("explorator")).toEqual(["todowrite", "read"])
  expect(usable("faber")).toEqual(["todowrite", "read"])
  expect(usable("general", false)).toEqual(["subagent", "read"])
})

describe("skills", () => {
  test("a user's copy wins, and a built-in skill with the same name is kept", async () => {
    const { skills, editor } = skillEditor([
      { id: "oracle", path: import.meta.path },
      { id: "report", path: "/builtin/report.md" },
    ])
    const renamed = registerSkills(editor, await packagedSkills(new Set(["token"])))
    expect(skills.get("oracle")?.path).toBe(import.meta.path)
    expect(skills.get("report")?.path).toBe("/builtin/report.md")
    expect(renamed).toEqual(new Map([["report", "vigilo-report"]]))
    expect(skills.has("vigilo-report")).toBe(true)
    expect(skills.has("reentrancy")).toBe(true)
    expect(skills.has("token")).toBe(false)
  })
})

test("a session with open to-dos is reminded once per state of the list", async () => {
  const stored = new Map<string, unknown>()
  const todos = new Todos({
    get: async (key: string) => stored.get(key),
    set: async (key: string, value: unknown) => void stored.set(key, value),
    remove: async (key: string) => void stored.delete(key),
  } as unknown as ConstructorParameters<typeof Todos>[0])
  const list = (status: Todo["status"]): Todo[] => [{ content: "audit", status }]

  expect(await todos.nudge("s")).toBeUndefined()
  await todos.write("s", list("pending"))
  expect(await todos.nudge("s")).toContain("0/1 completed")
  expect(await todos.nudge("s")).toBeUndefined()
  await todos.write("s", list("in_progress"))
  expect(await todos.nudge("s")).toBeDefined()
  await todos.write("s", list("completed"))
  expect(await todos.nudge("s")).toBeUndefined()
})
