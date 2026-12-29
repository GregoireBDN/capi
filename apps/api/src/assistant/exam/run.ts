import { recogniseByWords } from '../recognise'
import { freshCases } from './cases/fresh'
import { runExam } from './exam'
import { runWholeExam, type WholeScore } from './whole'

/**
 * `pnpm --filter @capi/api assistant:exam`: how many questions are read
 * whole, then the example phrases alone, and each mistake.
 */
const share = (count: number, asked: number) =>
  `${count} of ${asked} (${Math.round((100 * count) / asked)} %)`

const whole = (name: string, { asked, right, mistakes }: WholeScore) => [
  `${name}: ${share(right, asked)} read whole`,
  ...mistakes.map(
    ({ ask, wanted, got, wrong }) =>
      `  ${ask}\n    ${got} → ${wanted}; ${wrong.join(', ')}`,
  ),
]

const alone = runExam(recogniseByWords)
const lines = [
  ...whole('Use cases', runWholeExam()),
  ...whole('In other words', runWholeExam(freshCases, [])),
  '',
  `Example phrases alone, first try: ${share(alone.first, alone.asked)}`,
  `Among the choices offered:        ${share(alone.offered, alone.asked)}`,
  `Sure of itself and wrong:         ${share(alone.sureAndWrong, alone.asked)}`,
  ...alone.mistakes.map(
    ({ phrase, got }) =>
      `  ${phrase.text}\n    ${got.choices.join(', ')} → ${phrase.expected.join(' or ')}`,
  ),
]
process.stdout.write(`${lines.join('\n')}\n`)
