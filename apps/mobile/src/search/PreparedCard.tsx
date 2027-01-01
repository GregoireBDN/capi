import { Check } from 'lucide-react-native'
import { useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { unbroken } from '@capi/shared/conversation'
import { entryWords, openWords } from '@capi/shared/prepared-entry'
import { NotSharedError, saveEntry } from '@capi/shared/save-entry'
import type { AssistantPreparedDto } from '#/api/types.gen'
import { saveSnapshot } from '#/accounts/queries'
import { newKey } from '#/add/draft'
import { createDebt, replaceShares } from '#/add/queries'
import { saveBudget } from '#/budget/queries'
import { addExtraTrip, addTrip } from '#/cars/queries'
import { envelopeBadge } from '#/envelopes/badge'
import { moveMoney } from '#/envelopes/queries'
import { haptic } from '#/lib/haptics'
import { addExpense, refreshAll } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { saveOperation } from '#/operations/queries'
import { linkRepayment } from '#/owed/queries'
import { createEnvelope } from '#/reserves/queries'
import { updateItem } from '#/subscriptions/queries'
import { Disc } from '#/ui/Disc'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'

const KEY_HEIGHT = 48

/** Saves what a card shows, once however many times it is tapped. */
function useSaveEntry(
  entry: AssistantPreparedDto,
  onSaved: (page: string) => void,
) {
  // Sent again after a cut, the same card adds its operation or debt once.
  const [key] = useState(newKey)
  const sending = useRef(false)
  const [saving, setSaving] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)

  async function save() {
    if (sending.current) return
    sending.current = true
    setSaving(true)
    setFailure(null)
    try {
      const page = await saveEntry(entry, {
        budget: saveBudget,
        envelope: createEnvelope,
        move: moveMoney,
        operation: (body) => addExpense({ ...body, key }),
        share: replaceShares,
        repayment: linkRepayment,
        cancellation: updateItem,
        filing: (id, changes) => saveOperation(id, { changes }),
        trip: addTrip,
        usualTrip: addExtraTrip,
        value: saveSnapshot,
        debt: (body) => createDebt({ ...body, key }),
      })
      void refreshAll()
      haptic.done()
      onSaved(page)
    } catch (error) {
      haptic.refused()
      setFailure(
        error instanceof NotSharedError ? error.said : saveFailure(error),
      )
    }
    sending.current = false
    setSaving(false)
  }
  return { save, saving, failure }
}

/**
 * What was asked for, as it will be saved (#1675, #1929, #1936): nothing
 * is written before its key is tapped. What is said next corrects it, in a
 * card of its own; the key goes with the newest.
 */
export function PreparedCard({
  entry,
  mark,
  savedOn,
  replaced,
  onSaved,
  onOpen,
}: {
  entry: AssistantPreparedDto
  /** The category's or the envelope's own; a new one has none yet. */
  mark?: ReactNode
  savedOn?: string
  replaced: boolean
  onSaved: (page: string) => void
  onOpen: (page: string) => void
}) {
  const theme = useTheme()
  const { save, saving, failure } = useSaveEntry(entry, onSaved)
  const words = entryWords(entry)
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        {entry.kind === 'envelope' ? (
          <Disc {...envelopeBadge(entry, theme)} size={44} />
        ) : (
          mark
        )}
        <View style={{ flex: 1, minWidth: 0 }}>
          <T size={18} weight={600}>
            {unbroken(entry.name)}
          </T>
          <T size={15} color={theme.muted}>
            {words.kind}
          </T>
        </View>
      </View>
      {words.figure && (
        <T
          size={44}
          weight="figure"
          tabular
          maxFontSizeMultiplier={1}
          adjustsFontSizeToFit
          numberOfLines={1}
          style={{ marginTop: 10 }}
        >
          {words.figure}
        </T>
      )}
      {words.under && (
        <T size={16} color={theme.muted} style={{ marginTop: 2 }}>
          {words.under}
        </T>
      )}
      {failure && (
        <T
          size={16}
          color={theme.over}
          accessibilityLiveRegion="polite"
          style={{ marginTop: 12 }}
        >
          {failure}
        </T>
      )}
      {savedOn !== undefined ? (
        <Saved
          words={words.done}
          name={openWords(savedOn)}
          onOpen={() => onOpen(savedOn)}
        />
      ) : (
        !replaced && (
          <Press
            onPress={() => void save()}
            disabled={saving}
            accessibilityLabel={words.key}
            style={{
              marginTop: 16,
              minHeight: KEY_HEIGHT,
              borderRadius: KEY_HEIGHT / 2,
              paddingHorizontal: 16,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: theme.primary,
              opacity: saving ? 0.6 : 1,
            }}
          >
            <T size={17} weight={600} color={theme.onPrimary}>
              {words.key}
            </T>
          </Press>
        )
      )}
    </>
  )
}

/** In the key's place, as high as it was: nothing moves. */
function Saved({
  words,
  name,
  onOpen,
}: {
  words: string
  name: string
  onOpen: () => void
}) {
  const theme = useTheme()
  return (
    <View
      style={{
        marginTop: 16,
        minHeight: KEY_HEIGHT,
        borderRadius: KEY_HEIGHT / 2,
        paddingLeft: 16,
        paddingRight: 6,
        gap: 8,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: theme.band,
      }}
    >
      <Check size={18} color={theme.primary} />
      <T size={17} style={{ flex: 1 }}>
        {words}
      </T>
      <Press
        accessibilityLabel={name}
        onPress={onOpen}
        style={{
          minHeight: 44,
          paddingHorizontal: 10,
          justifyContent: 'center',
        }}
      >
        <T size={17} weight={600} color={theme.primary}>
          Ouvrir
        </T>
      </Press>
    </View>
  )
}
