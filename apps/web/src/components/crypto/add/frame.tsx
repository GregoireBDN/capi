import { Button, PANEL_FIRST_ROW, SheetBar, SheetHiddenBar } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import {
  CardBackContext,
  FORM_SHEET_KEY,
  FormSheetBody,
  FormSheetFooter,
} from '#/components/sheets'
import { StepTitle } from '#/components/steps'

/**
 * Where « Ajouter des cryptos » is shown (#1954): a screen of its own (the
 * first steps), or the page's panel, whose bar has the title, ‹ and ✕.
 */
const PanelContext = createContext(false)

export const InPanel = ({ children }: { children: ReactNode }) => (
  <PanelContext value={true}>{children}</PanelContext>
)

export const useInPanel = () => useContext(PanelContext)

interface AddPageProps {
  /** Empty where a figure takes its place. */
  title: string
  /** Its place's logo, before the title. */
  mark?: ReactNode
  /** One screen back; none on the first of a panel. */
  onBack?: () => void
  /** At the end of a panel's bar (« Ouvrir » the platform's site). */
  action?: ReactNode
  /** A `MoneyCard` says it: in a panel, no title above it. */
  card?: boolean
  children: ReactNode
}

/** A key at the foot of a screen. */
export interface AddKey {
  label: string
  onSelect: () => void
  disabled?: boolean
  busy?: boolean
  icon?: ReactNode
}

interface FootKeys {
  /** What goes on. */
  next?: AddKey
  /** Beside it, in the way back's place (« Retirer »). */
  other?: AddKey
}

/**
 * One screen of the journey: its title, its content, and at the foot the
 * way back beside what goes on. In the panel, ‹ is in the bar.
 */
export function AddPage({
  title,
  mark,
  onBack,
  action,
  card,
  next,
  other,
  children,
}: AddPageProps & FootKeys) {
  const inPanel = useInPanel()
  const keys = (
    <>
      {other ? (
        <PageKey {...other} quiet />
      ) : (
        !inPanel && onBack && <PageKey label="Retour" onSelect={onBack} quiet />
      )}
      {next && <PageKey {...next} />}
    </>
  )
  if (!inPanel) {
    return (
      <>
        {title && <StepTitle title={<Titled title={title} mark={mark} />} />}
        {children}
        <div className="mt-auto flex gap-2 *:flex-1 sm:mt-0">{keys}</div>
      </>
    )
  }
  return (
    <>
      {card ? (
        <PanelCard title={title} onBack={onBack}>
          {children}
        </PanelCard>
      ) : (
        <PanelPage title={title} mark={mark} onBack={onBack} action={action}>
          {children}
        </PanelPage>
      )}
      {(next || other) && (
        <FormSheetFooter>
          <div className="flex gap-2 *:flex-1">{keys}</div>
        </FormSheetFooter>
      )}
    </>
  )
}

/**
 * A screen that brings its own title and keys (`HoldingsList`,
 * `HoldingAmount`): only the panel's bar and its foot are around it.
 */
export function OwnPage(props: AddPageProps & FootKeys) {
  return useInPanel() ? <AddPage {...props} /> : props.children
}

function PanelPage({ title, mark, onBack, action, children }: AddPageProps) {
  return (
    <>
      <SheetBar
        title={<Titled title={title} mark={mark} />}
        onBack={onBack}
        action={action}
      />
      <FormSheetBody className="flex flex-col gap-4 space-y-0 pt-2">
        {children}
      </FormSheetBody>
    </>
  )
}

/** A page that is one card, ‹ and ✕ beside its badge. */
function PanelCard({
  title,
  onBack,
  children,
}: Pick<AddPageProps, 'title' | 'onBack' | 'children'>) {
  return (
    <>
      <SheetHiddenBar title={title} />
      <FormSheetBody className={cn(PANEL_FIRST_ROW, 'pb-2')}>
        <CardBackContext value={{ onBack }}>{children}</CardBackContext>
      </FormSheetBody>
    </>
  )
}

function Titled({ title, mark }: { title: string; mark?: ReactNode }) {
  if (!mark) return title
  return (
    <span className="flex min-w-0 items-center gap-3">
      {mark}
      <span className="min-w-0 truncate pb-[0.1em]">{title}</span>
    </span>
  )
}

function PageKey({
  label,
  onSelect,
  disabled,
  busy,
  icon,
  quiet = false,
}: AddKey & { quiet?: boolean }) {
  const inPanel = useInPanel()
  return (
    <Button
      variant={quiet ? 'secondary' : undefined}
      size="lg"
      fullWidth
      disabled={disabled}
      loading={busy}
      iconStart={icon}
      className={inPanel ? FORM_SHEET_KEY : undefined}
      onClick={onSelect}
    >
      {label}
    </Button>
  )
}
