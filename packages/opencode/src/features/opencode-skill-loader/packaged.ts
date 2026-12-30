import { existsSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { loadBuiltinSkillsFromDir } from "./loader"
import type { LoadedSkill } from "./types"

function packagedSkillsDir(): string | undefined {
  let dir = dirname(fileURLToPath(import.meta.url))
  while (dir !== dirname(dir)) {
    if (existsSync(join(dir, "package.json"))) return join(dir, "skills")
    dir = dirname(dir)
  }
  return undefined
}

/** The skills shipped with Vigilo, read from the package itself. */
export async function loadPackagedSkills(): Promise<LoadedSkill[]> {
  const dir = packagedSkillsDir()
  return dir ? loadBuiltinSkillsFromDir(dir) : []
}
