import type { DocumentKind } from '@capi/shared/documents'
import { Ban, FileText, Landmark, Paperclip, Wallet } from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import type { Tone } from '#/lib/theme'

/** Each kind's icon and hue (#789), the web's own. */
export const KIND_LOOK: Record<DocumentKind, { icon: LucideIcon; tone: Tone }> =
  {
    bank_statement: { icon: Landmark, tone: 'chart1' },
    payslip: { icon: Wallet, tone: 'chart2' },
    other: { icon: FileText, tone: 'chart4' },
    receipt: { icon: Paperclip, tone: 'chart7' },
    // #948: a subscription's cancellation proof, ⊘ as in « Résiliés ».
    cancellation: { icon: Ban, tone: 'chart5' },
  }
