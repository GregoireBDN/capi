import { recogniseByWords } from '../recognise'
import { runExam } from './exam'

/** `pnpm --filter @capi/api assistant:exam`: the score, then each mistake. */
const { asked, first, offered, sure, sureAndWrong, mistakes } =
  runExam(recogniseByWords)
const share = (count: number) =>
  `${count} of ${asked} (${Math.round((100 * count) / asked)} %)`

const lines = [
  `Understood at the first try: ${share(first)}`,
  `Among the choices offered:   ${share(offered)}`,
  `Answered without asking:     ${share(sure)}`,
  `… and wrong:                 ${share(sureAndWrong)}`,
  '',
  ...mistakes.map(
    ({ phrase, got }) =>
      `${got.sure ? '!' : ' '} ${phrase.text}\n    ${got.choices.join(', ')} → ${phrase.expected.join(' or ')}`,
  ),
]
process.stdout.write(`${lines.join('\n')}\n`)
