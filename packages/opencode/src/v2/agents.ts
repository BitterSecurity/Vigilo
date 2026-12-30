import type { AgentConfig } from "@opencode-ai/sdk"
import type { Plugin } from "@opencode/plugin"
import { createBuiltinAgents } from "../agents"
import type { AuditorOverrides } from "../agents/types"
import type { VigiloConfig } from "../plugin-config"

type AgentEditor = Parameters<Parameters<Plugin.Context["agent"]["transform"]>[0]>[0]
type AgentInfo = ReturnType<AgentEditor["list"]>[number]
type Rule = { action: string; resource: string; effect: "allow" | "ask" | "deny" }

export interface VigiloAgent {
  description?: string
  system: string
  mode: "primary" | "subagent" | "all"
  color?: string
  model?: { providerID: string; id: string; variant?: string }
  permissions: Rule[]
  options: { temperature?: number; topP?: number }
}

const V1_ACTIONS: Record<string, string> = { bash: "shell", task: "subagent" }

export function toPermissions(config: { permission?: unknown; tools?: Record<string, boolean> }): Rule[] {
  const rules: Rule[] = []
  for (const [tool, enabled] of Object.entries(config.tools ?? {})) {
    if (!enabled) rules.push({ action: V1_ACTIONS[tool] ?? tool, resource: "*", effect: "deny" })
  }
  for (const [name, value] of Object.entries((config.permission ?? {}) as Record<string, unknown>)) {
    const action = V1_ACTIONS[name] ?? name
    if (typeof value === "string") {
      rules.push({ action, resource: "*", effect: value as Rule["effect"] })
    } else if (value && typeof value === "object") {
      for (const [resource, effect] of Object.entries(value)) {
        rules.push({ action, resource, effect: effect as Rule["effect"] })
      }
    }
  }
  return rules
}

export function parseModel(model: string): { providerID: string; id: string } | undefined {
  const slash = model.indexOf("/")
  return slash > 0 && slash < model.length - 1
    ? { providerID: model.slice(0, slash), id: model.slice(slash + 1) }
    : undefined
}

/**
 * Builds the agents for OpenCode 2. An agent without a model uses the session's model, so one is set only when the
 * user chose it or it is available.
 */
export async function buildAgents(
  config: VigiloConfig,
  availableModels: Set<string>,
): Promise<Map<string, VigiloAgent>> {
  const overrides = (config.auditors ?? {}) as AuditorOverrides
  const built = await createBuiltinAgents({
    disabledAgents: config.disabled_auditors,
    agentOverrides: overrides,
    systemDefaultModel: "",
    availableModels,
  })

  const agents = new Map<string, VigiloAgent>()
  for (const [id, agent] of Object.entries(built) as Array<[string, AgentConfig]>) {
    const override = overrides[id as keyof AuditorOverrides]
    const chosen = override?.model ?? (availableModels.has(agent.model ?? "") ? agent.model : undefined)
    const model = chosen ? parseModel(chosen) : undefined
    agents.set(id, {
      description: agent.description,
      system: agent.prompt ?? "",
      mode: agent.mode ?? "subagent",
      color: agent.color,
      model: model && { ...model, ...(override?.variant ? { variant: override.variant } : {}) },
      permissions: toPermissions(agent as { permission?: unknown; tools?: Record<string, boolean> }),
      options: { temperature: override?.temperature, topP: override?.top_p },
    })
  }
  return agents
}

export function registerAgents(editor: AgentEditor, agents: Map<string, VigiloAgent>): void {
  // Start from the default agent's rules, so the user's own permissions still apply.
  const base = editor.get("build")?.permissions ?? []
  for (const [id, agent] of agents) {
    editor.update(id, (info) => {
      Object.assign(info, {
        description: agent.description,
        system: agent.system,
        mode: agent.mode,
        color: agent.color,
        permissions: [...base, ...agent.permissions],
        ...(agent.model ? { model: agent.model } : {}),
      } as Partial<AgentInfo>)
    })
  }
  if (!agents.has("vigilo")) return
  editor.default("vigilo")
  for (const id of ["build", "plan"]) {
    if (!editor.get(id)) continue
    editor.update(id, (info) => {
      info.mode = "subagent"
      info.hidden = true
    })
  }
}
