import { IconDisc, Switch } from '@capi/ui'
import { CAPTURE_WORDS } from '@capi/shared/capture-setup'
import { SmartphoneNfcIcon } from 'lucide-react'
import { useId } from 'react'
import { toast } from '#/lib/toast'
import { Section } from '../pages/parts'
import { useSwitchCaptureInvite } from './queries'

/** What comes without being sent (#1866): only on or off. */
export function ByItself({ on }: { on: boolean }) {
  const id = useId()
  const change = useSwitchCaptureInvite()
  return (
    <Section title="Tout seul">
      <div className="card-surface rounded-card flex items-center gap-3 p-4">
        <IconDisc color="var(--primary)" shape="tile" size="lg">
          <SmartphoneNfcIcon />
        </IconDisc>
        <label htmlFor={id} className="min-w-0 flex-1 cursor-pointer">
          <span className="block font-medium">{CAPTURE_WORDS.title}</span>
          <span className="text-muted-foreground block text-xs">
            Sur iPhone, dès le deuxième jour
          </span>
        </label>
        <Switch
          id={id}
          checked={change.isPending ? change.variables : on}
          disabled={change.isPending}
          onCheckedChange={(next) =>
            change.mutate(next, {
              onError: () => toast.error('Pas enregistré, réessaie'),
            })
          }
        />
      </div>
    </Section>
  )
}
