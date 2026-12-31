import { describe, expect, test } from "bun:test"
import { Reports } from "./reports"

type Messages = Parameters<Reports["dedupe"]>[1]

const report = (id: string, text: string) =>
  `<background-result kind="subagent" sessionID="${id}" state="completed" description="x">\n${text}\n</background-result>`
const user = (text: string) => ({ role: "user", content: [{ type: "text", text }] })
const tool = (value: unknown, type = "text") => ({
  role: "tool",
  content: [{ type: "tool-result", id: "c", name: "background_output", result: { type, value } }],
})
const dedupe = (reports: Reports, ...messages: unknown[]) =>
  (reports.dedupe("parent", messages as Messages) as unknown as Array<{ content: Array<{ text: string }> }>).map(
    (message) => message.content[0].text,
  )

describe("Reports", () => {
  test("shortens a report whose text a tool already returned, before or after it", () => {
    for (const result of [tool("Session ID: ses_a\nlong answer"), tool([{ type: "text", text: "ses_a: long answer" }], "content")]) {
      expect(dedupe(new Reports(), result, user(report("ses_a", "long answer")))[1]).not.toContain("long answer")
      expect(dedupe(new Reports(), user(report("ses_a", "long answer")), result)[0]).not.toContain("long answer")
    }
  })

  test("keeps the report when the tool result was cut or belongs to another task", () => {
    const answer = report("ses_a", "start middle end")
    expect(dedupe(new Reports(), tool("ses_a: start ... end"), user(answer))[1]).toBe(answer)
    expect(dedupe(new Reports(), tool("ses_b: start middle end"), user(answer))[1]).toBe(answer)
  })

  test("treats each round of a continued task separately", () => {
    const [, first, second] = dedupe(new Reports(), tool("ses_a: round two"), user(report("ses_a", "round one")), user(report("ses_a", "round two")))
    expect(first).toContain("round one")
    expect(second).not.toContain("round two")
  })

  test("leaves other messages unchanged", () => {
    const messages = [user("hello"), tool("ses_a: hi")] as unknown as Messages
    expect(new Reports().dedupe("parent", messages)).toEqual(messages)
    expect(new Reports().dedupe("parent", messages)[0]).toBe(messages[0])
  })

  test("knows what the parent's last request held", () => {
    const reports = new Reports()
    dedupe(reports, user(report("ses_a", "answer")))
    expect(reports.has("parent", "ses_a", "answer")).toBe(true)
    expect(reports.has("parent", "ses_a", "new answer")).toBe(false)
    expect(reports.has("other", "ses_a", "answer")).toBe(false)
    dedupe(reports, user("the history was compacted"))
    expect(reports.has("parent", "ses_a", "answer")).toBe(false)
  })
})
