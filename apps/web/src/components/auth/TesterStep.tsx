import { TESTER_SIGN_UP } from '@capi/shared/privacy'
import { Button, cn } from '@capi/ui'
import { EyeIcon, LockIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { AuthFrame, AuthPanel } from './AuthFrame'

/**
 * What a tester is told before the account exists (#1523), on a screen of its
 * own (the owner, 2026-12-29): what the person who invites sees, what they
 * never see, then « OK » opens the account.
 */
export function TesterStep({
  invitedBy,
  onNext,
}: {
  invitedBy: string | null
  onNext: () => void
}) {
  return (
    <AuthFrame>
      <AuthPanel title={TESTER_SIGN_UP.title}>
        <Told
          title={TESTER_SIGN_UP.seenBy(invitedBy)}
          lines={TESTER_SIGN_UP.seen}
          icon={<EyeIcon />}
          className="bg-primary/10 [&_svg]:text-primary"
        />
        <Told
          title={TESTER_SIGN_UP.neverSeen}
          lines={TESTER_SIGN_UP.never}
          icon={<LockIcon />}
          className="bg-success/15 [&_svg]:text-success-foreground"
        />
        <p className="text-muted-foreground px-1 text-center text-sm text-balance">
          {TESTER_SIGN_UP.refuse}
        </p>
        <Button type="button" size="xl" fullWidth onClick={onNext}>
          {TESTER_SIGN_UP.go}
        </Button>
      </AuthPanel>
    </AuthFrame>
  )
}

function Told({
  title,
  lines,
  icon,
  className,
}: {
  title: string
  lines: readonly string[]
  icon: ReactNode
  className: string
}) {
  return (
    <section
      className={cn(
        'rounded-card flex gap-3 p-3.5 [&_svg]:mt-0.5 [&_svg]:size-5 [&_svg]:shrink-0',
        className,
      )}
    >
      {icon}
      <div className="min-w-0">
        <h2 className="font-semibold">{title}</h2>
        <ul>
          {lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>
    </section>
  )
}
