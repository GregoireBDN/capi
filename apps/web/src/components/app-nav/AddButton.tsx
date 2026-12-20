import { useNavigate } from '@tanstack/react-router'
import {
  ArrowDownLeftIcon,
  FileUpIcon,
  HandCoinsIcon,
  PlusIcon,
  RotateCwIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { useRef, useState } from 'react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  TabBarAction,
} from '@capi/ui'
import type { TransactionKind } from '#/api/types.gen'
import {
  ChooseKindProvider,
  ManualTransactionSheet,
} from '#/components/expenses'
import { ROUTES } from '#/lib/routes'

/** What the editor adds: a kind, or an expense paid for someone. */
type Adding = { kind: TransactionKind; sharing: boolean }

const EXPENSE: Adding = { kind: 'expense', sharing: false }

/** How long a finger stays on the « + » before its menu opens. */
const LONG_PRESS_MS = 450

/** The long press's menu: everything but the plain expense. */
const MENU: readonly { label: string; icon: ReactNode; adding?: Adding }[] = [
  {
    label: 'Revenu',
    icon: <ArrowDownLeftIcon aria-hidden />,
    adding: { kind: 'income', sharing: false },
  },
  {
    label: 'Virement',
    icon: <RotateCwIcon aria-hidden />,
    adding: { kind: 'transfer', sharing: false },
  },
  {
    label: 'Payé pour quelqu’un',
    icon: <HandCoinsIcon aria-hidden />,
    adding: { kind: 'expense', sharing: true },
  },
]

/**
 * The tab bar's « + » (#1242, the owner's « A · Direct »): a tap opens
 * adding an expense on its amount, the kind switch at its top (Dépense ·
 * Revenu · Virement); a long press, or a right click, opens a short menu
 * (Revenu, Virement, Payé pour quelqu’un, Importer un relevé).
 */
export function AddButton() {
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const [editorOpen, setEditorOpen] = useState(false)
  const [adding, setAdding] = useState<Adding>(EXPENSE)
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  /** The long press opened the menu: the click that ends it adds nothing. */
  const pressed = useRef(false)

  function add(next: Adding) {
    setMenuOpen(false)
    setAdding(next)
    setEditorOpen(true)
  }
  function stopPress() {
    clearTimeout(timer.current)
  }
  function openMenu() {
    stopPress()
    pressed.current = true
    setMenuOpen(true)
  }

  return (
    <>
      <DropdownMenu open={menuOpen} onOpenChange={setMenuOpen}>
        <DropdownMenuTrigger asChild>
          <TabBarAction
            icon={<PlusIcon aria-hidden />}
            label="Ajouter"
            className="[-webkit-touch-callout:none]"
            // The menu opens on a long press only: a tap adds an expense
            // (the trigger's own opening on a press is turned off).
            onPointerDown={(event) => {
              event.preventDefault()
              pressed.current = false
              stopPress()
              timer.current = setTimeout(openMenu, LONG_PRESS_MS)
            }}
            onPointerUp={stopPress}
            onPointerLeave={stopPress}
            onPointerCancel={stopPress}
            onContextMenu={(event) => {
              event.preventDefault()
              openMenu()
            }}
            onKeyDown={(event) => {
              // Enter and Space add, ↓ opens the menu (the trigger's own).
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              add(EXPENSE)
            }}
            onClick={() => {
              if (pressed.current) {
                pressed.current = false
                return
              }
              add(EXPENSE)
            }}
          />
        </DropdownMenuTrigger>
        <DropdownMenuContent
          side="top"
          align="center"
          sideOffset={14}
          className="w-56"
        >
          {MENU.map((entry) => (
            <DropdownMenuItem
              key={entry.label}
              onSelect={() => entry.adding && add(entry.adding)}
            >
              {entry.icon}
              {entry.label}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => void navigate({ to: ROUTES.import })}
          >
            <FileUpIcon aria-hidden />
            Importer un relevé
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ChooseKindProvider value>
        <ManualTransactionSheet
          open={editorOpen}
          onOpenChange={setEditorOpen}
          initialKind={adding.kind}
          startSharing={adding.sharing}
        />
      </ChooseKindProvider>
    </>
  )
}
