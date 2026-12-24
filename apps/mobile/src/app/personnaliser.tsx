import {
  defaultElements,
  editedLayout,
  ELEMENT_RULES,
  missingElements,
} from '@capi/shared/dashboard'
import type { ElementType } from '@capi/shared/dashboard'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { ChevronLeft } from 'lucide-react-native'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { ScrollView, View } from 'react-native'
import { ElementList } from '#/home/editor/ElementList'
import { ElementSettings } from '#/home/editor/ElementSettings'
import { haptic } from '#/lib/haptics'
import { layoutQuery, saveLayout, useModules } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import type { DashboardLayoutDto, DashboardWidgetDto } from '#/api/types.gen'
import { SaveDock } from '#/ui/KeyboardDock'
import { PanelPages } from '#/ui/PanelPages'
import { Press } from '#/ui/Press'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'

/** « Personnaliser » the dashboard, in one half panel of two pages. */
export default function Personalise() {
  const { data } = useQuery(layoutQuery)
  return <Sheet>{data && <Editor layout={data} />}</Sheet>
}

/**
 * One draft of the whole layout, saved at once by « Enregistrer »; swiping
 * the panel down with changes asks first. An element's settings are the
 * panel's second page, never a panel over it.
 */
function Editor({ layout }: { layout: DashboardLayoutDto }) {
  const theme = useTheme()
  const isOn = useModules()
  const { type } = useLocalSearchParams<{ type?: ElementType }>()
  // Without a retired element (#949) nor a switched-off module's (#982).
  const [{ saved, unseen }] = useState(() => editedLayout(layout.widgets, isOn))
  const [draft, setDraft] = useState(saved)
  const [reset, setReset] = useState(false)
  const [editing, setEditing] = useState(
    saved.some((widget) => widget.type === type) ? type : undefined,
  )
  const [step, setStep] = useState(editing ? 1 : 0)
  const [dragging, setDragging] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string>()
  const changed = reset || JSON.stringify(draft) !== JSON.stringify(saved)
  const letGo = useUnsaved(changed)
  const current = draft.find((widget) => widget.type === editing)

  const change = (next: DashboardWidgetDto[]) => {
    setReset(false)
    setDraft(next)
  }
  const turn = (next: number) => {
    haptic.open()
    setStep(next)
  }

  async function save() {
    setBusy(true)
    setError(undefined)
    try {
      if (changed) await saveLayout(reset ? null : [...draft, ...unseen])
      haptic.done()
      letGo()
      router.back()
    } catch (failure) {
      haptic.refused()
      setError(saveFailure(failure))
      setBusy(false)
    }
  }

  return (
    <>
      <PanelPages step={step} onStep={turn} locked={!current || dragging}>
        <Page title="Personnaliser" still={dragging}>
          <ElementList
            draft={draft}
            missing={missingElements(
              new Set(draft.map((widget) => widget.type)),
              unseen,
              isOn,
            )}
            canReset={layout.custom || changed}
            onDraft={change}
            onReset={() => {
              setDraft(defaultElements())
              setReset(true)
            }}
            onOpen={(next) => {
              setEditing(next)
              turn(1)
            }}
            onDragging={setDragging}
          />
        </Page>
        <Page
          title={current ? ELEMENT_RULES[current.type].name : ''}
          still={dragging}
          onBack={() => turn(0)}
        >
          {current && (
            <ElementSettings
              widget={current}
              onChange={(values) =>
                change(
                  draft.map((widget) =>
                    widget.type === current.type
                      ? { ...widget, ...values }
                      : widget,
                  ),
                )
              }
              onDragging={setDragging}
            />
          )}
        </Page>
      </PanelPages>
      <SaveDock
        busy={busy}
        onSave={() => void save()}
        above={
          error && (
            <T
              size={16.5}
              weight={500}
              color={theme.destructive}
              accessibilityLiveRegion="polite"
              style={{ textAlign: 'center' }}
            >
              {error}
            </T>
          )
        }
      />
    </>
  )
}

/** A page of the panel: its name, with the way back to the first one. */
function Page({
  title,
  still,
  onBack,
  children,
}: {
  title: string
  /** A row is held: the page must not scroll under it. */
  still: boolean
  onBack?: () => void
  children: ReactNode
}) {
  const theme = useTheme()
  const name = (
    <T size={27} weight={600} accessibilityRole="header" numberOfLines={1}>
      {title}
    </T>
  )
  return (
    <ScrollView
      scrollEnabled={!still}
      contentContainerStyle={{
        padding: 18,
        paddingTop: 30,
        paddingBottom: 130,
        gap: 16,
      }}
    >
      {onBack ? (
        <Press
          sink={0.98}
          accessibilityLabel="Retour à Personnaliser"
          onPress={onBack}
          style={{
            minHeight: 44,
            gap: 6,
            marginLeft: -6,
            flexDirection: 'row',
            alignItems: 'center',
          }}
        >
          <ChevronLeft size={28} color={theme.primary} strokeWidth={2.4} />
          {name}
        </Press>
      ) : (
        <View style={{ minHeight: 44, justifyContent: 'center' }}>{name}</View>
      )}
      {children}
    </ScrollView>
  )
}
