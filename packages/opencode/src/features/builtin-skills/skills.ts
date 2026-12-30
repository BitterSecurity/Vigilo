import type { BuiltinSkill } from "./types"

/** Vigilo's skills are files in the package's `skills` folder. See `loadPackagedSkills`. */

export const builtinSkills: BuiltinSkill[] = []

export function getBuiltinSkills(): BuiltinSkill[] {
  return builtinSkills
}

export function getBuiltinSkill(name: string): BuiltinSkill | undefined {
  return builtinSkills.find((s) => s.name === name)
}
