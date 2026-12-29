import { z } from 'zod'
import { ApiError } from '../api/client.js'
import type { TestersReportDto } from '../api/types.js'
import { frenchDate, THIRD_PARTY_NOTE, thirdParty } from '../format.js'
import { defineTool, ToolInputError } from './tool.js'

const CLOSED =
  'Les retours des testeurs ne sont pas ouverts à ce compte : l’administrateur les ouvre dans les Réglages du site d’admin, « Claude lit les retours ».'

const STATES = { new: 'nouveau', todo: 'à faire', done: 'réglé' } as const

type Sent = TestersReportDto['feedback'][number]

/** Two lines: what and where, then the tester's own words. */
function sentLines(one: Sent): string {
  const { device, appVersion } = one
  const where = [
    one.place,
    ...[device, appVersion].filter(Boolean).map(thirdParty),
  ].join(', ')
  const words = one.text ? thirdParty(one.text) : 'sans texte'
  const picture = one.hasPicture ? ' (une image, sur le site d’admin)' : ''
  return `- ${frenchDate(one.sentOn)}, ${STATES[one.state]}, ${one.kind}${one.page ? `, page ${one.page}` : ''} (${where})\n  ${words}${picture}`
}

const people = (n: number) => `${n} personne${n > 1 ? 's' : ''}`

function figureLines(data: TestersReportDto): string[] {
  const { minutes, blocks, counted } = data
  const opened = (rows: TestersReportDto['pages']) =>
    rows
      .filter((row) => row.people > 0)
      .map((row) => `${row.name} ${row.people}`)
      .join(', ') || 'aucun'
  return [
    `Le test au ${frenchDate(data.today)} : ${people(data.testers)}, ${counted} avec un compte et comptées.`,
    ...data.readings
      .filter(({ base }) => base > 0)
      .map((r) => `- ${r.people} sur ${r.base} ${r.did} (visé : ${r.goal})`),
    `- ${minutes.mean} min par personne venue cette semaine (de ${minutes.least} à ${minutes.most})`,
    '',
    'Ce qui bloque, en deux semaines :',
    ...(blocks.length === 0 ? ['- rien'] : []),
    ...blocks.flatMap((block) => [
      `- ${block.name} : ${people(block.people)}, ${block.times} fois`,
      ...block.causes.map(
        (c) => `  - ${c.cause}, page ${c.page} : ${c.times} fois`,
      ),
    ]),
    '',
    `Pages ouvertes en une semaine, sur ${counted} : ${opened(data.pages)}.`,
    `Gestes faits en une semaine, sur ${counted} : ${opened(data.gestures)}.`,
  ]
}

export const testersReportTool = defineTool({
  name: 'testers_report',
  title: 'Retours des testeurs',
  description:
    'What Capi’s testers sent and how they get on (counts). Read only.',
  inputSchema: {
    settled: z.boolean().optional().describe('Settled ones too.'),
  },
  async run({ api }, { settled = false }) {
    const data = await api
      .get<TestersReportDto>('/api/testers-report')
      .catch((error: unknown) => {
        if (error instanceof ApiError && error.status === 404)
          throw new ToolInputError(CLOSED)
        throw error
      })
    const shown = data.feedback.filter((f) => settled || f.state !== 'done')
    const done = data.feedback.length - shown.length
    return [
      `Retours des testeurs${settled ? '' : ' à traiter'} : ${shown.length}${done > 0 ? ` (et ${done} réglé${done > 1 ? 's' : ''})` : ''}`,
      ...shown.map(sentLines),
      '',
      ...figureLines(data),
      '',
      THIRD_PARTY_NOTE,
    ].join('\n')
  },
})
