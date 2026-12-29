import {
  defaultElements,
  editedLayout,
  ELEMENT_RULES,
  missingElements,
} from '@capi/shared/dashboard'
import type { ElementType } from '@capi/shared/dashboard'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useState } from 'react'
import { ElementList } from '#/home/editor/ElementList'
import { ElementSettings } from '#/home/editor/ElementSettings'
import { haptic } from '#/lib/haptics'
import { layoutQuery, saveLayout, useModules } from '#/lib/queries'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import type { DashboardLayoutDto, DashboardWidgetDto } from '#/api/types.gen'
import { SaveDock } from '#/ui/KeyboardDock'
import { PanelPage } from '#/ui/PanelPage'
import { PanelPages } from '#/ui/PanelPages'
import { backTo } from '#/ui/PanelTop'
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
        <PanelPage title="Personnaliser" foot={130} still={dragging}>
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
        </PanelPage>
        <PanelPage
          title={current ? ELEMENT_RULES[current.type].name : ''}
          foot={130}
          still={dragging}
          back={backTo(() => turn(0), 'Retour à Personnaliser')}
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
        </PanelPage>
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
