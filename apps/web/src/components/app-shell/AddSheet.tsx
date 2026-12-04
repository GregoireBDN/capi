import { useNavigate } from '@tanstack/react-router'
import {
  ArrowDownUpIcon,
  BanknoteIcon,
  FileUpIcon,
  HandCoinsIcon,
  ReceiptEuroIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import {
  NavTile,
  NavTiles,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@capi/ui'
import type { NavTileTone } from '@capi/ui'
import type { TransactionKind } from '#/api/types.gen'
import { ManualTransactionSheet } from '#/components/expenses/ManualTransactionSheet'
import { ROUTES } from '#/lib/routes'

/** What the « + » adds: a kind of operation, or someone paid for. */
type Adding = { kind: TransactionKind; sharing: boolean }

interface Choice {
  label: string
  icon: ReactNode
  tone: NavTileTone
  adding?: Adding
}

/**
 * The tiles of the « + » (#710, the owner's mockups): the three kinds, the
 * expense paid for someone, then the import.
 */
const CHOICES: readonly Choice[] = [
  {
    label: 'Dépense',
    icon: <ReceiptEuroIcon aria-hidden />,
    tone: 'orange',
    adding: { kind: 'expense', sharing: false },
  },
  {
    label: 'Revenu',
    icon: <BanknoteIcon aria-hidden />,
    tone: 'green',
    adding: { kind: 'income', sharing: false },
  },
  {
    label: 'Virement',
    icon: <ArrowDownUpIcon aria-hidden />,
    tone: 'blue',
    adding: { kind: 'transfer', sharing: false },
  },
  {
    label: 'Payé pour quelqu’un',
    icon: <HandCoinsIcon aria-hidden />,
    tone: 'pink',
    adding: { kind: 'expense', sharing: true },
  },
  {
    label: 'Importer un relevé',
    icon: <FileUpIcon aria-hidden />,
    tone: 'amber',
  },
]

/**
 * « Ajouter », the sheet the tab bar's « + » opens (#710): a tile per
 * thing to add, each opening its existing flow (the transaction editor on
 * its kind, « J’ai payé pour quelqu’un » opening by itself at its options,
 * or the import page). A glass sheet from the bottom, ✕ and a swipe down
 * close it.
 */
export function AddSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const navigate = useNavigate()
  const [adding, setAdding] = useState<Adding | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)

  function choose(choice: Choice) {
    onOpenChange(false)
    if (!choice.adding) {
      void navigate({ to: ROUTES.import })
      return
    }
    setAdding(choice.adding)
    setEditorOpen(true)
  }

  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          className="data-[side=bottom]:pb-[max(1rem,env(safe-area-inset-bottom))]"
        >
          <SheetHeader>
            <SheetTitle>Ajouter</SheetTitle>
            <SheetDescription className="sr-only">
              Ce que vous voulez ajouter.
            </SheetDescription>
          </SheetHeader>
          {/* Three a row, then the last two wider: no empty cell (the
              owner's mockups). */}
          <NavTiles className="grid-cols-6 gap-2.5 px-4 sm:grid-cols-6 [&>li]:col-span-2 [&>li:nth-last-child(-n+2)]:col-span-3">
            {CHOICES.map((choice) => (
              <NavTile
                key={choice.label}
                asChild
                icon={choice.icon}
                label={choice.label}
                tone={choice.tone}
                className="min-h-[96px] px-1.5 [&_[data-slot=nav-tile-label]]:text-[13px]"
              >
                <button type="button" onClick={() => choose(choice)} />
              </NavTile>
            ))}
          </NavTiles>
        </SheetContent>
      </Sheet>
      <ManualTransactionSheet
        open={editorOpen}
        onOpenChange={setEditorOpen}
        initialKind={adding?.kind ?? 'expense'}
        startSharing={adding?.sharing ?? false}
      />
    </>
  )
}
