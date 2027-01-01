import type { ComponentProps } from 'react'
import { HoldingsPicker } from '#/holdings/HoldingsPicker'
import { useInk } from './ink'
import { BigFigure } from '#/ui/BigFigure'
import { T } from '#/ui/T'
import { View } from 'react-native'
import { Key, Title } from './parts'
import { Foot, KeyPair, Rise } from './Stage'

/**
 * What an account holds, one after the other (#1955, the owner's « Un par
 * un », 2027-01-01): the total, the search and the ones already there
 * (`HoldingsPicker`), then the two keys.
 */
export function HoldingsList({
  title,
  note,
  total,
  onBack,
  onDone,
  busy = false,
  ...picker
}: Omit<ComponentProps<typeof HoldingsPicker>, 'ink'> & {
  title: string
  note?: string
  /** In the title's place once something is there. */
  total: { label: string; value: string } | null
  onBack: () => void
  onDone: () => void
  /** « Continuer » is at work. */
  busy?: boolean
}) {
  const ink = useInk()
  return (
    <>
      <Rise at={0}>
        {total ? (
          <Total {...total} />
        ) : (
          <Title title={title} note={note} />
        )}
      </Rise>
      <Rise at={1}>
        <HoldingsPicker {...picker} ink={ink} />
      </Rise>
      <Foot>
        <KeyPair
          back={
            <Key quiet label="Retour" disabled={busy} onPress={onBack} />
          }
          on={
            <Key
              label="Continuer"
              busy={busy}
              disabled={picker.held.length === 0}
              onPress={onDone}
            />
          }
        />
      </Foot>
    </>
  )
}
