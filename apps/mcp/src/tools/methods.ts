import { z } from 'zod'
import { type SkillFile, skillBundle, skillVersion } from '../skill.js'
import { defineTool } from './tool.js'

/** Each method of the « Capi » Skill (#1057), by the name a client asks for. */
const TOPICS = {
  rules: [],
  month_review: ['references/bilan-du-mois.md'],
  statement: ['references/import-releve.md', 'references/export-banque.md'],
  operations: ['references/operations.md'],
  investments: ['references/placements.md', 'references/crypto.md'],
  document: ['references/document.md'],
  finance_review: ['references/point-finances.md'],
  project: ['references/projet.md'],
} as const satisfies Record<string, readonly SkillFile[]>

type Topic = keyof typeof TOPICS

/**
 * The Skill's methods served by the server itself (#1057), for the
 * assistants that have no Skill (ChatGPT, Gemini): read from `skills/capi/`
 * on every call, so they are always the current ones. Read only, no API call.
 */
export const capiMethodsTool = defineTool({
  name: 'capi_methods',
  title: 'Méthodes Capi',
  description:
    'The Capi Skill for clients without it: rules, plus a topic’s method. Read before a review, an import or a write.',
  inputSchema: {
    topic: z.enum(Object.keys(TOPICS) as [Topic, ...Topic[]]).optional(),
  },
  async run(_context, args) {
    const files: SkillFile[] = ['SKILL.md', ...TOPICS[args.topic ?? 'rules']]
    const version = skillVersion()
    return [
      `Méthodes Capi${version ? ` (version ${version})` : ''}. Elles priment sur tes habitudes ; ne passe pas \`skill\` à accounts_overview.`,
      '',
      skillBundle(files),
    ].join('\n')
  },
})
