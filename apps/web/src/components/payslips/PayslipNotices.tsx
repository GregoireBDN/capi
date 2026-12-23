import { TriangleAlertIcon } from 'lucide-react'
import type { PayslipDto } from '#/api/types.gen'
import { formatCents } from '@capi/shared/money'
import { PayBar } from './PayBar'

export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="bg-warning/15 rounded-card flex items-center gap-2 p-3 text-sm [&_svg]:size-4 [&_svg]:shrink-0">
      <TriangleAlertIcon className="text-warning" />
      {children}
    </p>
  )
}

export function PreviewSummary({ payslip }: { payslip: PayslipDto }) {
  return (
    <div className="card-surface rounded-card space-y-2 p-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-muted-foreground text-sm">Net payé</span>
        <span className="text-lg font-semibold whitespace-nowrap tabular-nums">
          {formatCents(payslip.netPaidCents)}
        </span>
      </div>
      <PayBar payslip={payslip} />
      {payslip.lines.length > 0 && (
        <p className="text-muted-foreground text-sm">
          {payslip.lines.length} lignes lues
        </p>
      )}
    </div>
  )
}
