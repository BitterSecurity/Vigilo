import { expect, test } from "bun:test"
import { VigiloConfigSchema } from "../config/schema"
import { loadBuiltinCommands } from "../features/builtin-commands"
import { createBuiltinAgents } from "./utils"

test("every agent the prompts delegate to is registered", async () => {
  const agents = await createBuiltinAgents()
  const texts = [
    ...Object.values(agents).map((agent) => agent.prompt ?? ""),
    ...Object.values(loadBuiltinCommands()).map((command) => command.template ?? ""),
  ]
  const named = new Set(texts.flatMap((text) => [...text.matchAll(/subagent_type="([a-z-]+)"/g)].map((match) => match[1])))
  expect(named).toContain("faber")
  expect([...named].filter((name) => !agents[name])).toEqual([])
})

test("every registered agent can be configured and disabled", async () => {
  const names = Object.keys(await createBuiltinAgents())
  const config = VigiloConfigSchema.parse({
    auditors: Object.fromEntries(names.map((name) => [name, { model: "p/m" }])),
    disabled_auditors: names,
  })
  expect(Object.keys(config.auditors ?? {}).sort()).toEqual([...names].sort())
  expect(await createBuiltinAgents({ disabledAgents: config.disabled_auditors })).toEqual({})
})
