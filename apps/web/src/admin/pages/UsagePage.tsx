import { gesturesOf, screensOf } from '@capi/shared/usage-reading'
import { ChartBlock } from '../charts/ChartBlock'
import { CountRows } from '../charts/CountRows'
import { BoxWorth } from '../charts/StepRows'
import { TimeRows } from '../charts/TimeRows'
import type { Figures } from '../figures'
import { ADMIN_PAGES } from '../paths'
import { Page, Quiet } from './parts'
import { GESTURE_LOOK, SCREEN_LOOK } from './usage-look'
import { WithFigures } from './WithFigures'

/** Usage (#1683): the time per person, the pages and the gestures. */
export function UsagePage() {
  return (
    <Page page={ADMIN_PAGES.usage}>
      <WithFigures>{(figures) => <Usage {...figures} />}</WithFigures>
    </Page>
  )
}

/** What someone did, and the names of what nobody did. */
function split<TName extends string>(
  counts: readonly { name: TName; people: number }[],
  looks: Record<TName, (typeof SCREEN_LOOK)['home']>,
) {
  const rows = counts.map(({ name, people }) => ({ ...looks[name], people }))
  return {
    done: rows.filter((row) => row.people > 0),
    never: rows.filter((row) => row.people === 0).map((row) => row.name),
  }
}

function Usage({ figures, testers, base }: Figures) {
  const pages = split(screensOf(figures, base), SCREEN_LOOK)
  const gestures = split(gesturesOf(figures, base), GESTURE_LOOK)
  const worth = <BoxWorth>1 testeur</BoxWorth>
  return (
    <div className="space-y-8">
      <TimeRows people={testers} />
      <ChartBlock
        title="Pages ouvertes"
        end={worth}
        legend={<Never names={pages.never} />}
      >
        {pages.done.length > 0 && <CountRows rows={pages.done} base={base} />}
      </ChartBlock>
      <ChartBlock
        title="Ce qu’ils ont fait"
        end={worth}
        legend={<Never names={gestures.never} />}
      >
        {gestures.done.length > 0 && (
          <CountRows rows={gestures.done} base={base} />
        )}
      </ChartBlock>
      <Quiet>En une semaine. Pages et gestes comptés sans prénom.</Quiet>
    </div>
  )
}

/** What nobody did, in one line: a mark each would say nothing. */
function Never({ names }: { names: readonly string[] }) {
  if (names.length === 0) return null
  return (
    <p className="text-muted-foreground text-sm text-pretty">
      <span className="text-foreground font-medium">
        Personne pour l’instant&nbsp;:{' '}
      </span>
      {names.map((name) => name.replaceAll(' ', '\u00a0')).join(', ')}
    </p>
  )
}
