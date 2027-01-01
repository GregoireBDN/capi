import { LoaderCircleIcon, MicIcon } from 'lucide-react'
import { cn } from '@capi/ui'
import { MIC } from '@capi/shared/dictation'
import type { Dictation } from './use-dictation'

const SAYS: Record<Dictation['state'], string> = {
  ready: MIC.start,
  getting: 'Installation de la voix',
  listening: MIC.stop,
}

/** The field's microphone: blue, with a halo, for as long as it listens. */
export function MicKey({ state, toggle }: Dictation) {
  const listens = state === 'listening'
  const Icon = state === 'getting' ? LoaderCircleIcon : MicIcon
  return (
    <button
      type="button"
      aria-label={SAYS[state]}
      title={SAYS[state]}
      aria-pressed={listens}
      aria-busy={state === 'getting'}
      onClick={toggle}
      className={cn(
        'touch-hitbox focus-visible:ring-ring/85 relative grid size-[40px] shrink-0 cursor-pointer place-items-center rounded-full outline-none focus-visible:ring-3',
        listens
          ? 'bg-primary/15 text-primary'
          : 'text-muted-foreground hover:text-foreground',
      )}
    >
      {listens && (
        <span
          aria-hidden
          className="bg-primary/25 absolute inset-0 animate-ping rounded-full motion-reduce:animate-none"
        />
      )}
      <Icon
        aria-hidden
        className={cn('relative size-5', state === 'getting' && 'animate-spin')}
      />
    </button>
  )
}
