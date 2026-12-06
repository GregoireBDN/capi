import { expect } from 'vitest'

type Result = { text: string; isError: boolean }
interface Session {
  rawCall: (name: string, args?: Record<string, unknown>) => Promise<Result>
  writes: () => unknown[]
}

const REFUSED = "rien n'a été modifié. Voici l'aperçu."

function previewIdOf(text: string): string {
  const id = /previewId: "([^"]+)"/.exec(text)?.[1]
  expect(id, text).toBeDefined()
  return id as string
}

/**
 * #834, for one write tool: `confirm: true` without a preview's id, with an
 * id made up or with the id of other arguments writes nothing and previews;
 * with the id of a preview of the same arguments it writes.
 */
export async function expectPreviewGate(
  session: Session,
  name: string,
  args: Record<string, unknown>,
  changed: Record<string, unknown>,
) {
  const straight = await session.rawCall(name, { ...args, confirm: true })
  expect(straight.isError, straight.text).toBe(false)
  expect(straight.text).toContain(REFUSED)
  expect(session.writes()).toHaveLength(0)

  const made = await session.rawCall(name, {
    ...args,
    confirm: true,
    previewId: `${previewIdOf(straight.text).split('.')[0]}.${'A'.repeat(22)}`,
  })
  expect(made.text).toContain(REFUSED)
  expect(session.writes()).toHaveLength(0)

  const preview = await session.rawCall(name, args)
  expect(preview.text).not.toContain(REFUSED)
  const previewId = previewIdOf(preview.text)
  const other = await session.rawCall(name, {
    ...changed,
    confirm: true,
    previewId,
  })
  expect(other.text).toContain(REFUSED)
  expect(session.writes()).toHaveLength(0)

  const done = await session.rawCall(name, {
    ...args,
    confirm: true,
    previewId,
  })
  expect(done.isError, done.text).toBe(false)
  expect(done.text).not.toContain(REFUSED)
  expect(session.writes().length).toBeGreaterThan(0)
  return done
}
