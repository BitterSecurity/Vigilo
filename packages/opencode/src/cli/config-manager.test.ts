import { expect, test } from "bun:test"
import { hasVigilo } from "./config-manager"

test("finds the package or a clone in either version's plugin list", () => {
  expect(hasVigilo({ plugin: ["vigilo@1.0.2"] })).toBe(true)
  expect(hasVigilo({ plugins: ["/home/me/Vigilo/packages/opencode"] })).toBe(true)
  expect(hasVigilo({ plugins: [{ package: "C:\\src\\vigilo\\packages\\opencode" }] })).toBe(true)
  expect(hasVigilo({ plugin: ["oh-my-opencode", "vigilocity"], plugins: ["./other"] })).toBe(false)
  expect(hasVigilo({})).toBe(false)
})
