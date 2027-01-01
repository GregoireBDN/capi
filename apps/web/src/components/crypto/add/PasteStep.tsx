import { NEVER_THE_PHRASE, pastedAddress } from '@capi/shared/crypto-address'
import { ADDRESS_FAMILY_WORDS } from '@capi/shared/crypto-places'
import type { AddressFamily, CryptoPlace } from '@capi/shared/crypto-places'
import { Button } from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  CircleAlertIcon,
  CircleCheckIcon,
  ClipboardPasteIcon,
  LockIcon,
} from 'lucide-react'
import { useId, useRef } from 'react'
import { AddPage } from './frame'
import { PlaceMark } from './PlaceMark'

/** What the browser lets a page read from the clipboard, on a tap. */
async function readClipboard(): Promise<string | null> {
  try {
    return (await navigator.clipboard.readText()).trim() || null
  } catch {
    return null
  }
}

/**
 * The wallet's public address pasted (#1954): what it is, said at once,
 * then it is followed. A secret one is stopped here, never sent.
 */
export function PasteStep({
  place,
  family,
  value,
  onChange,
  busy,
  failure,
  onDone,
  onBack,
}: {
  place: CryptoPlace
  family: AddressFamily
  value: string
  onChange: (value: string) => void
  busy: boolean
  failure: string | null
  onDone: () => void
  onBack: () => void
}) {
  const id = useId()
  const field = useRef<HTMLTextAreaElement>(null)
  const said = pastedAddress(value)
  const words = failure ? ({ tone: 'wrong', text: failure } as const) : said
  return (
    <AddPage
      title={place.name}
      mark={<PlaceMark place={place} />}
      onBack={onBack}
      next={{
        label: 'Continuer',
        disabled: said?.tone !== 'ok',
        busy,
        onSelect: onDone,
      }}
    >
      <div className="card-surface rounded-card space-y-3 p-4">
        <label htmlFor={id} className="block text-[17px] font-semibold">
          Ton adresse {ADDRESS_FAMILY_WORDS[family].name}
        </label>
        <textarea
          id={id}
          ref={field}
          rows={3}
          value={value}
          placeholder={ADDRESS_FAMILY_WORDS[family].looks}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          aria-invalid={words !== null && words.tone !== 'ok'}
          aria-describedby={`${id}-said`}
          onChange={(event) => onChange(event.target.value)}
          className="field-fill placeholder:text-muted-foreground focus-visible:ring-ring/50 block w-full resize-none rounded-[16px] px-4 py-3 text-[17px] leading-snug break-all outline-none focus-visible:ring-[3px]"
        />
        <Button
          variant="secondary"
          size="lg"
          fullWidth
          iconStart={<ClipboardPasteIcon />}
          className="bg-primary/10 text-primary hover:bg-primary/15"
          onClick={async () => {
            const text = await readClipboard()
            if (text) onChange(text)
            else field.current?.focus()
          }}
        >
          Coller
        </Button>
        <p
          id={`${id}-said`}
          aria-live="polite"
          className={cn(
            'flex min-h-[24px] items-center justify-center gap-2 text-center text-[15px] leading-tight font-medium [&_svg]:size-[18px] [&_svg]:shrink-0',
            words && words.tone !== 'ok' && 'text-destructive',
          )}
        >
          {words &&
            (words.tone === 'ok' ? (
              <CircleCheckIcon aria-hidden className="text-primary" />
            ) : (
              <CircleAlertIcon aria-hidden />
            ))}
          {words?.text}
        </p>
      </div>
      <p className="flex items-center justify-center gap-2 text-[16px] font-semibold [&_svg]:size-[18px]">
        <LockIcon aria-hidden />
        {NEVER_THE_PHRASE}
      </p>
    </AddPage>
  )
}
