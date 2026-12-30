import { AsyncLocalStorage } from "node:async_hooks"

const current = new AsyncLocalStorage<string>()

/** Runs `fn` with `directory` as the project. OpenCode 2 serves many projects from one process. */
export function withProjectDirectory<T>(directory: string, fn: () => T): T {
  return current.run(directory, fn)
}

/** The project a tool call belongs to. OpenCode 1 starts one process inside the project. */
export function projectDirectory(): string {
  return current.getStore() ?? process.cwd()
}
