import { cn } from '@capi/ui'
import {
  BanIcon,
  FileTextIcon,
  LandmarkIcon,
  PaperclipIcon,
  WalletIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { DocumentKind } from '#/api/types.gen'

/** Each kind's icon, hue and names (#789). */
export const KIND_LOOK: Record<
  DocumentKind,
  { icon: LucideIcon; tone: string; one: string; many: string }
> = {
  bank_statement: {
    icon: LandmarkIcon,
    tone: 'var(--chart-1)',
    one: 'Relevé',
    many: 'Relevés',
  },
  payslip: {
    icon: WalletIcon,
    tone: 'var(--chart-2)',
    one: 'Fiche de paie',
    many: 'Fiches de paie',
  },
  other: {
    icon: FileTextIcon,
    tone: 'var(--chart-4)',
    one: 'Autre',
    many: 'Autres',
  },
  receipt: {
    icon: PaperclipIcon,
    tone: 'var(--chart-7)',
    one: 'Justificatif',
    many: 'Justificatifs',
  },
  // #948: a subscription's cancellation proof, ⊘ as in « Résiliés ».
  cancellation: {
    icon: BanIcon,
    tone: 'var(--chart-5)',
    one: 'Résiliation',
    many: 'Résiliations',
  },
}

/** A kind's icon on a disc of its hue. */
export function DocumentDisc({
  kind,
  className,
}: {
  kind: DocumentKind
  className?: string
}) {
  const { icon: Icon, tone } = KIND_LOOK[kind]
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-10 shrink-0 items-center justify-center rounded-full [&_svg]:size-5',
        className,
      )}
      style={{
        background: `color-mix(in oklab, ${tone} 18%, var(--panel-tile, transparent))`,
        color: tone,
      }}
    >
      <Icon />
    </span>
  )
}
