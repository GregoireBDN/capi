import {
  Button,
  Sheet,
  SheetBar,
  SheetContent,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import { CheckIcon, CopyIcon } from 'lucide-react'
import { cloneElement, useState } from 'react'
import type { ReactElement, ReactNode } from 'react'
import { toast } from 'sonner'
import { ASSISTANTS } from '@capi/shared/assistants'
import type { AssistantId } from '@capi/shared/assistants'
import { AssistantLogo } from './AssistantLogo'
import { askLabel, askLinks, askText } from '@capi/shared/ask-phrases'
import { isMac } from './is-mac'
import type { AskContext, AskPhraseId } from '@capi/shared/ask-phrases'
import { writeClipboard } from './CopyBlock'

/** What the sheet asks: a phrase and the page's month, nothing else. */
export interface Asking {
  phrase: AskPhraseId
  context?: AskContext
}

/**
 * « Demander à l'IA » (#1059): the question in quotes, then one key per
 * connected assistant that opens it with the question typed (Gemini takes
 * no question in a link: it is copied), and « Copier ». A bottom sheet on
 * phones, like « Ajouter ».
 */
export function AskSheet({
  asking,
  assistants,
  onClose,
}: {
  asking: Asking | null
  assistants: readonly AssistantId[]
  onClose: () => void
}) {
  const [copied, setCopied] = useState(false)
  const text = asking ? askText(asking.phrase, asking.context) : ''
  const mac = isMac()
  const isMobile = useIsMobile()

  async function copy(then?: string) {
    try {
      await writeClipboard(text)
      setCopied(true)
      toast.success(then ?? 'Question copiée')
    } catch {
      toast.error('Copie impossible. Sélectionnez le texte et copiez-le.')
    }
  }

  return (
    <Sheet
      open={asking !== null}
      onOpenChange={(open) => {
        if (!open) {
          setCopied(false)
          onClose()
        }
      }}
    >
      <SheetContent
        side={isMobile ? 'bottom' : 'center'}
        className="pb-4 data-[side=bottom]:pb-[max(1rem,env(safe-area-inset-bottom))] data-[side=center]:max-w-md"
      >
        <SheetBar title={asking ? askLabel(asking.phrase) : ''} />
        <SheetDescription className="sr-only">
          Ouvrir un assistant avec cette question.
        </SheetDescription>
        <div className="space-y-4 px-4">
          <blockquote className="raised-surface rounded-control px-4 py-3 text-[17px] leading-snug text-pretty">
            «&nbsp;{text}&nbsp;»
          </blockquote>
          <ul aria-label="Assistants" className="space-y-2">
            {ASSISTANTS.filter(({ id }) => assistants.includes(id)).map(
              ({ id, name }) => {
                const links = askLinks(id, text, { mac })
                return (
                  <li key={id} className="flex gap-2">
                    {links.length > 0 ? (
                      links.map((link) => (
                        <AskKey key={link.href} id={id} label={link.label}>
                          <a
                            href={link.href}
                            target={
                              link.href.startsWith('https:')
                                ? '_blank'
                                : undefined
                            }
                            rel="noreferrer noopener"
                            onClick={onClose}
                          />
                        </AskKey>
                      ))
                    ) : (
                      <AskKey id={id} label={name} note="Copier">
                        <button
                          type="button"
                          onClick={() =>
                            void copy(
                              `Question copiée : collez-la dans ${name}`,
                            )
                          }
                        />
                      </AskKey>
                    )}
                  </li>
                )
              },
            )}
          </ul>
          <Button
            type="button"
            variant="secondary"
            outline
            className="min-h-11 w-full"
            iconStart={copied ? <CheckIcon /> : <CopyIcon />}
            onClick={() => void copy()}
          >
            {copied ? 'Copié' : 'Copier'}
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}

/** One assistant's key: its mark and name, a link or a button. */
function AskKey({
  id,
  label,
  note,
  children,
}: {
  id: AssistantId
  label: string
  note?: string
  children: ReactElement<{ className?: string; children?: ReactNode }>
}) {
  const className =
    'track-surface focus-visible:ring-ring/50 flex min-h-[60px] flex-1 items-center gap-3 rounded-[14px] px-3 text-[17px] font-semibold outline-none focus-visible:ring-3'
  const body = (
    <>
      <AssistantLogo id={id} size="sm" />
      <span className="min-w-0 flex-1 text-left">{label}</span>
      {note && (
        <span className="text-muted-foreground text-[14px] font-normal">
          {note}
        </span>
      )}
    </>
  )
  return cloneElement(children, { className, children: body })
}
