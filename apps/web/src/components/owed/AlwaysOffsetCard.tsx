import { cn } from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeftRightIcon, CheckIcon, HandCoinsIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'
import type { ContactOwedDto } from '#/api/types.gen'
import { afterOwedChanged, owedErrorMessage, updateContact } from './queries'

/**
 * The standing choices with someone, « Automatique » at the bottom of their
 * page, as pills to tick (the owner's ask, 2026-12-13, no switches): « Toujours régler d'avance » (#1070) once something is shared with
 * them each month, or while on: their money in repays what they owe, then
 * pays their charges to come ahead; « Toujours compenser » (#484) once they
 * were owed both ways, or while on. The offsets made are in « Les comptes »
 * (⇆ on what they settled).
 */
export function AlwaysOffsetCard({ data }: { data: ContactOwedDto }) {
  const { contact } = data
  const queryClient = useQueryClient()
  const always = useMutation({
    mutationFn: (alwaysOffset: boolean) =>
      updateContact(contact.id, { alwaysOffset }),
    onSuccess: async (_, alwaysOffset) => {
      await afterOwedChanged(queryClient)
      toast.success(
        alwaysOffset
          ? `Compensé automatiquement avec ${contact.name}`
          : `Plus de compensation automatique avec ${contact.name}`,
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const ahead = useMutation({
    mutationFn: (alwaysPayAhead: boolean) =>
      updateContact(contact.id, { alwaysPayAhead }),
    onSuccess: async (_, alwaysPayAhead) => {
      await afterOwedChanged(queryClient)
      toast.success(
        alwaysPayAhead
          ? `Virements de ${contact.name} réglés d’avance automatiquement`
          : `Plus de règlement d’avance automatique avec ${contact.name}`,
      )
    },
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  const both =
    data.owedToMe.totals.totalCents > 0 && data.iOwe.totals.totalCents > 0
  const showOffset = both || contact.alwaysOffset || data.offsets.length > 0
  const showAhead =
    contact.alwaysPayAhead ||
    data.sharedItems.some((item) => item.direction === 'debit')
  if (!showOffset && !showAhead) return null
  return (
    <section aria-label="Automatique" className="space-y-2">
      <h2 className="text-muted-foreground px-3 text-sm font-medium">
        Automatique
      </h2>
      {showAhead && (
        <ChoicePill
          icon={<HandCoinsIcon />}
          label="Régler d’avance"
          colour="var(--chart-income)"
          on={ahead.isPending ? ahead.variables : contact.alwaysPayAhead}
          onFlip={(next) => ahead.mutate(next)}
        />
      )}
      {showOffset && (
        <ChoicePill
          icon={<ArrowLeftRightIcon />}
          label="Compenser"
          colour="var(--primary)"
          on={always.isPending ? always.variables : contact.alwaysOffset}
          onFlip={(next) => always.mutate(next)}
        />
      )}
    </section>
  )
}

/**
 * One standing choice as a pill to tick, like « De quoi as-tu besoin ? »
 * (#985, the owner's ask, 2026-12-13): its icon on a disc of its colour and
 * a few words on one line; ticked, a wash of the colour, its edge and a
 * check disc at the right end; not ticked, raised.
 */
function ChoicePill({
  icon,
  label,
  colour,
  on,
  onFlip,
}: {
  icon: ReactNode
  label: string
  colour: string
  on: boolean
  onFlip: (next: boolean) => void
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onFlip(!on)}
      style={
        on
          ? {
              background: `color-mix(in oklab, ${colour} 22%, var(--card))`,
              boxShadow: `inset 0 0 0 2px ${colour}`,
            }
          : undefined
      }
      className={cn(
        'flex min-h-14 w-full items-center gap-3 rounded-full py-2 pr-4 pl-2.5 text-left text-sm font-medium transition',
        !on && 'glass-card text-muted-foreground',
      )}
    >
      <span
        aria-hidden
        style={{
          background: `color-mix(in oklab, ${colour} 18%, var(--card))`,
          color: colour,
        }}
        className="ring-card grid h-[30px] w-[44px] shrink-0 place-items-center rounded-full ring-2 [&_svg]:size-4"
      >
        {icon}
      </span>
      <span className="cap-trim min-w-0 flex-1 whitespace-nowrap">{label}</span>
      {on && (
        <span
          aria-hidden
          style={{ background: colour }}
          className="grid size-5 shrink-0 place-items-center rounded-full text-white [&_svg]:size-3"
        >
          <CheckIcon strokeWidth={3.5} />
        </span>
      )}
    </button>
  )
}
