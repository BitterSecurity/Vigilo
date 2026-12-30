import { existsSync } from "node:fs"
import type { Plugin } from "@opencode/plugin"
import { loadPackagedSkills } from "../features/opencode-skill-loader/packaged"
import { extractSkillTemplate } from "../features/opencode-skill-loader/skill-content"

type SkillEditor = Parameters<Parameters<Plugin.Context["skill"]["transform"]>[0]>[0]
type SkillInfo = Parameters<SkillEditor["add"]>[0]

export async function packagedSkills(disabled: Set<string>): Promise<SkillInfo[]> {
  const skills = (await loadPackagedSkills()).filter((skill) => !disabled.has(skill.name))
  return Promise.all(
    skills.map(
      async (skill) =>
        ({
          id: skill.name,
          name: skill.name,
          description: skill.definition.description,
          path: skill.path,
          content: await extractSkillTemplate(skill),
        }) as unknown as SkillInfo,
    ),
  )
}

/**
 * Adds the packaged skills and returns the ones that had to be renamed. A copy the user installed wins. OpenCode's
 * built-in skills, which are not files, can share a name with a different purpose: "report" files an OpenCode issue.
 */
export function registerSkills(editor: SkillEditor, skills: SkillInfo[]): Map<string, string> {
  const renamed = new Map<string, string>()
  for (const skill of skills) {
    const existing = editor.get(skill.id)
    if (!existing) {
      editor.add(skill)
    } else if (!existsSync(existing.path)) {
      const id = `vigilo-${skill.id}`
      renamed.set(skill.id, id)
      editor.add({ ...skill, id, name: id } as unknown as SkillInfo)
    }
  }
  return renamed
}
