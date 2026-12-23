import {
  Button,
  Card,
  ConfirmDialog,
  Sheet,
  SheetBar,
  SheetBarAction,
  SheetContent,
  cn,
  useIsMobile,
} from '@capi/ui'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  EyeIcon,
  EyeOffIcon,
  GripVerticalIcon,
  PlusIcon,
  RotateCcwIcon,
  SettingsIcon,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type {
  DashboardLayoutDto,
  DashboardWidgetDto,
  DashboardWidgetType,
} from '#/api/types.gen'
import { reorder, useSortable } from '#/components/shared'
import { SheetScroll, editorSide } from '#/components/sheets'
import { AccountTypeBadge } from '#/components/transactions'
import { accountsQuery } from '#/lib/queries'
import { ELEMENTS, newElement } from './catalogue'
import { missingElements, useEditedLayout } from './module-elements'
import { resetDashboardLayout, saveDashboardLayout } from './queries'
import { ElementSettings, IconToggle } from './ElementSettings'

/** An element's badge: its icon on its tone. */
function ElementBadge({ type }: { type: DashboardWidgetType }) {
  const { icon: Icon, tone } = ELEMENTS[type]
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-[32px] shrink-0 items-center justify-center rounded-full [&_svg]:size-[16px]',
        tone,
      )}
    >
      <Icon />
    </span>
  )
}

/**
 * « Personnaliser » (#495, the owner's direction « B. Une liste »): one row
 * per element in its order, dragged by its handle to move it (↑ ↓ from
 * the keyboard), a switch to show it, its
 * accounts as icons; a tap opens its settings. « Ajouter » lists the
 * elements not placed, « Par défaut » brings today's dashboard back. Like
 * every editor, it edits one draft and ✓ saves it all at once; ✕ with
 * changes asks first.
 */
export function DashboardEditor({
  open,
  onOpenChange,
  layout,
  initialType,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  layout: DashboardLayoutDto
  /** Opens straight on this element's settings. */
  initialType?: DashboardWidgetType
}) {
  const isMobile = useIsMobile()
  // The open editor says whether it may close (no changes, else it asks).
  const mayClose = useRef<() => boolean>(() => true)
  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (next || mayClose.current()) onOpenChange(next)
      }}
      unsaved={false} // It asks by itself: its choices are taps.
    >
      <SheetContent
        side={editorSide(isMobile)}
        className="flex flex-col gap-0 overflow-hidden data-[side=editor]:h-(--panel-most) data-[side=center]:h-[min(44rem,calc(100svh-2rem))]"
      >
        {open && (
          <Editor
            layout={layout}
            initialType={initialType}
            mayClose={mayClose}
            onClose={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function Editor({
  layout,
  initialType,
  mayClose,
  onClose,
}: {
  layout: DashboardLayoutDto
  initialType?: DashboardWidgetType
  mayClose: { current: () => boolean }
  onClose: () => void
}) {
  const client = useQueryClient()
  // Without a retired element (#949) nor a switched-off module's (#982).
  const { saved, unseen, isOn } = useEditedLayout(layout.widgets)
  const [draft, setDraft] = useState(saved)
  const [reset, setReset] = useState(false)
  const [editing, setEditing] = useState<DashboardWidgetType | null>(
    initialType ?? null,
  )
  const [saving, setSaving] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [moved, setMoved] = useState('')
  const sortable = useSortable({
    count: draft.length,
    onMove: (from, to) => {
      setReset(false)
      setMoved(
        `${ELEMENTS[draft[from].type].name} : position ${to + 1} sur ${draft.length}`,
      )
      setDraft((list) => reorder(list, from, to))
    },
  })
  const changed = reset || JSON.stringify(draft) !== JSON.stringify(saved)
  useEffect(() => {
    mayClose.current = () => {
      if (!changed) return true
      setConfirming(true)
      return false
    }
  })
  const current = editing
    ? draft.find((widget) => widget.type === editing)
    : undefined

  function update(
    type: DashboardWidgetType,
    values: Partial<DashboardWidgetDto>,
  ) {
    setReset(false)
    setDraft((list) =>
      list.map((widget) =>
        widget.type === type ? { ...widget, ...values } : widget,
      ),
    )
  }

  async function save() {
    if (!changed) return onClose()
    setSaving(true)
    try {
      await (reset
        ? resetDashboardLayout(client)
        : saveDashboardLayout(client, [...draft, ...unseen]))
      onClose()
    } catch {
      toast.error('Impossible d’enregistrer le tableau de bord.')
    } finally {
      setSaving(false)
    }
  }

  const saveAction = (
    <SheetBarAction
      label="Enregistrer"
      loading={saving}
      onClick={() => void save()}
    />
  )

  if (current) {
    return (
      <>
        <SheetBar
          title={ELEMENTS[current.type].name}
          onBack={() => setEditing(null)}
          backLabel="Personnaliser"
          action={saveAction}
        />
        <SheetScroll className="space-y-5 px-4 pb-6">
          <ElementSettings
            widget={current}
            onChange={(values) => update(current.type, values)}
          />
        </SheetScroll>
      </>
    )
  }

  const placed = new Set(draft.map((widget) => widget.type))
  const missing = missingElements(placed, unseen, isOn)

  return (
    <>
      <SheetBar title="Personnaliser" closeLabel="Fermer" action={saveAction} />
      <SheetScroll className="space-y-3 px-3 pb-6">
        <p
          id="dashboard-drag-help"
          className="text-muted-foreground flex items-center gap-1 px-1 text-xs"
        >
          <GripVerticalIcon aria-hidden className="size-3.5" />
          Glissez pour changer l’ordre
          <span className="sr-only">, ou flèches haut et bas</span>
        </p>
        <ul
          className={cn('space-y-2', sortable.dragging && 'select-none')}
          aria-label="Éléments affichés"
        >
          {draft.map((widget, index) => (
            <ElementRow
              key={widget.type}
              widget={widget}
              sortable={sortable.item(index)}
              handle={sortable.handle(index)}
              onShow={(shown) => update(widget.type, { hidden: !shown })}
              onOpen={() => setEditing(widget.type)}
            />
          ))}
        </ul>
        <p className="sr-only" aria-live="polite">
          {moved}
        </p>
        {missing.length > 0 && (
          <>
            <h3 className="text-muted-foreground px-1 pt-1 text-xs font-normal">
              Ajouter
            </h3>
            <Card className="gap-0 px-1 py-1">
              <ul className="space-y-0.5">
                {missing.map((type) => (
                  <li key={type}>
                    <button
                      type="button"
                      aria-label={`Ajouter ${ELEMENTS[type].name}`}
                      onClick={() => {
                        setReset(false)
                        setDraft((list) => [...list, newElement(type)])
                      }}
                      className="hover:bg-muted/50 focus-visible:ring-ring flex min-h-12 w-full items-center gap-3 rounded-lg px-3 text-left outline-none focus-visible:ring-2"
                    >
                      <ElementBadge type={type} />
                      <span className="flex-1 text-sm font-medium">
                        {ELEMENTS[type].name}
                      </span>
                      <span className="bg-primary/10 text-primary grid size-8 place-items-center rounded-full">
                        <PlusIcon className="size-4" aria-hidden />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          </>
        )}
        <div className="flex justify-center pt-1">
          <Button
            variant="secondary"
            ghost
            disabled={!layout.custom && !changed}
            onClick={() => {
              setDraft(defaultLayout())
              setReset(true)
            }}
          >
            <RotateCcwIcon aria-hidden />
            Par défaut
          </Button>
        </div>
      </SheetScroll>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        onConfirm={() => {
          setConfirming(false)
          onClose()
        }}
        title={'Abandonner les modifications\u00a0?'}
        confirmLabel="Abandonner"
        cancelLabel="Continuer"
        variant="danger"
      />
    </>
  )
}

/** The elements with something to set: their accounts, envelopes, budgets or own choices. */
function hasSettings(type: DashboardWidgetType): boolean {
  const info = ELEMENTS[type]
  return (
    Boolean(info.accountTypes) ||
    Boolean(info.envelopes) ||
    Boolean(info.budgets) ||
    type === 'balances' ||
    type === 'upcoming_debits' ||
    type === 'owed'
  )
}

/** Today's dashboard, as « Par défaut » shows it before saving. */
function defaultLayout(): DashboardWidgetDto[] {
  return (['tracked_budgets', 'net_worth'] as const).map(newElement)
}

function ElementRow({
  widget,
  sortable,
  handle,
  onShow,
  onOpen,
}: {
  widget: DashboardWidgetDto
  sortable: ReturnType<ReturnType<typeof useSortable>['item']>
  handle: ReturnType<ReturnType<typeof useSortable>['handle']>
  onShow: (shown: boolean) => void
  onOpen: () => void
}) {
  const { name } = ELEMENTS[widget.type]
  const settable = hasSettings(widget.type)
  return (
    <li
      ref={sortable.ref}
      style={sortable.style}
      className={cn(
        // One tile per element, so each line stands apart (#495).
        'card-surface rounded-control flex min-h-[3.2rem] items-center gap-0.5 px-1 transition-shadow',
        sortable.dragging && 'shadow-glass-lg ring-primary/50 ring-2',
      )}
    >
      <button
        type="button"
        aria-label={`Déplacer ${name}`}
        aria-describedby="dashboard-drag-help"
        {...handle}
        className={cn(
          'text-muted-foreground hover:text-foreground focus-visible:ring-ring grid h-[44px] w-[28px] shrink-0 cursor-grab touch-none place-items-center rounded-md outline-none focus-visible:ring-2 [&_svg]:size-[20px]',
          sortable.dragging && 'text-primary cursor-grabbing',
        )}
      >
        <GripVerticalIcon aria-hidden />
      </button>
      {/* The name opens the settings too; ⚙ is the button that says so. */}
      <div
        onClick={settable ? onOpen : undefined}
        className={cn(
          'flex min-h-11 min-w-0 flex-1 items-center gap-2 py-1.5',
          settable && 'cursor-pointer',
          widget.hidden && 'opacity-45',
        )}
      >
        <ElementBadge type={widget.type} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">{name}</span>
          <ChosenAccounts ids={widget.accountIds} />
        </span>
      </div>
      <IconToggle
        label={`Afficher ${name}`}
        checked={!widget.hidden}
        onClick={() => onShow(widget.hidden)}
      >
        {widget.hidden ? <EyeOffIcon /> : <EyeIcon />}
      </IconToggle>
      {settable ? (
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Réglages de ${name}`}
          className="text-muted-foreground hover:text-foreground hover:bg-muted/60 focus-visible:ring-ring grid size-[44px] shrink-0 place-items-center rounded-full outline-none focus-visible:ring-2 [&_svg]:size-[20px]"
        >
          <SettingsIcon aria-hidden />
        </button>
      ) : (
        // Nothing to set: the eye stays where it is on the other rows.
        <span aria-hidden className="size-[44px] shrink-0" />
      )}
    </li>
  )
}

/** The chosen accounts of an element, as their type icons. */
function ChosenAccounts({ ids }: { ids: string[] | null }) {
  const { data } = useQuery(accountsQuery)
  if (ids === null || !data) return null
  const accounts = data.filter((account) => ids.includes(account.id))
  return (
    <span className="mt-0.5 flex flex-wrap gap-1" aria-label="Comptes choisis">
      {accounts.map((account) => (
        <AccountTypeBadge key={account.id} type={account.type} size="sm" />
      ))}
      {accounts.length === 0 && (
        <span className="text-warning-foreground dark:text-warning text-xs">
          Aucun compte
        </span>
      )}
    </span>
  )
}

/* ---------------------------------------------------------------------------
 * One element's settings
 * ------------------------------------------------------------------------- */
