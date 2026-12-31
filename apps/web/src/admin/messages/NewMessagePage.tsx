import { Button, cn } from '@capi/ui'
import { ArrowRightIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { AdminAnnouncementsDto } from '#/api/types.gen'
import { LoadError } from '#/components/errors'
import { Page } from '../pages/parts'
import { ADMIN_PAGES } from '../paths'
import type { MessageStep } from '../paths'
import { audienceOf, draftOf, withKind } from './draft'
import type { Draft } from './draft'
import { PhonePreview } from './PhonePreview'
import { useMessages } from './queries'
import { SendKey } from './SendKey'
import { StepBar } from './StepBar'
import { stepBefore } from './steps'
import { WhatStep } from './WhatStep'
import { WhenStep } from './WhenStep'
import { WhoStep } from './WhoStep'
import { WordsStep } from './WordsStep'

interface Steps {
  step: MessageStep
  onStep: (step: MessageStep) => void
}

/**
 * « Nouveau message » (#1850, « Trois questions »): what to show, to whom,
 * when, one at a time, the message on its phone all along.
 */
export function NewMessagePage({ step: asked, onStep }: Steps) {
  const { data, error, refetch } = useMessages()
  /** None until a message is chosen, or once the page is read again. */
  const [draft, setDraft] = useState<Draft | null>(null)
  const step = draft ? asked : 'what'
  const before = draft && stepBefore(step, draft.kind)
  const back = before
    ? { ...ADMIN_PAGES.newMessage, search: { step: before } as never }
    : ADMIN_PAGES.messages
  return (
    <Page page={ADMIN_PAGES.newMessage} back={back}>
      <StepBar step={step} onStep={onStep} />
      {data && (!draft || step === 'what') && (
        <div className="space-y-4">
          <Question>Que veux-tu montrer&nbsp;?</Question>
          <WhatStep
            installable={data.installable}
            onPick={(kind) => {
              setDraft((now) => (now ? withKind(now, kind) : draftOf(kind)))
              onStep(kind === 'text' ? 'words' : 'who')
            }}
          />
        </div>
      )}
      {data && draft && step !== 'what' && (
        <Making
          {...data}
          step={step}
          onStep={onStep}
          draft={draft}
          onSet={(change) => setDraft((now) => now && { ...now, ...change })}
        />
      )}
      {!data && error && <LoadError error={error} onRetry={refetch} />}
    </Page>
  )
}

function Question({ children }: { children: ReactNode }) {
  return (
    <h2 className="font-heading px-1 text-xl font-semibold tracking-tight">
      {children}
    </h2>
  )
}

const QUESTIONS = {
  who: 'À qui\u00a0?',
  when: 'Quand\u00a0?',
} as const

/** A question on the left, the message on its phone on the right. */
function Making({
  step,
  onStep,
  draft,
  onSet,
  people,
  today,
}: Pick<AdminAnnouncementsDto, 'people' | 'today'> & {
  step: Exclude<MessageStep, 'what'>
  onStep: Steps['onStep']
  draft: Draft
  onSet: (change: Partial<Draft>) => void
}) {
  const reached = audienceOf(draft, people)
  const blank = draft.kind === 'text' && draft.title.trim() === ''
  // The words as they are typed, their place kept before the first one.
  const message = {
    kind: draft.kind,
    title: draft.title.trim() || 'Ton titre',
    body: draft.body.trim() || null,
    page: draft.page,
    image: draft.image,
  }
  return (
    <div className="grid gap-5 @min-[34rem]:grid-cols-[minmax(0,1fr)_auto] @min-[34rem]:items-start @min-[34rem]:gap-9">
      <div className="min-w-0 space-y-4">
        {/* « Message » is lit above, its fields say the rest. */}
        {step !== 'words' && <Question>{QUESTIONS[step]}</Question>}
        {step === 'words' && <WordsStep draft={draft} onSet={onSet} />}
        {step === 'who' && (
          <WhoStep draft={draft} people={people} onSet={onSet} />
        )}
        {step === 'when' && (
          <WhenStep draft={draft} today={today} onSet={onSet} />
        )}
        {step === 'when' ? (
          <SendKey draft={draft} today={today} reached={reached} />
        ) : (
          <Button
            size="xl"
            fullWidth
            disabled={step === 'words' ? blank : reached.length === 0}
            onClick={() => onStep(step === 'words' ? 'who' : 'when')}
          >
            Suivant
            <ArrowRightIcon className="size-5" />
          </Button>
        )}
      </div>
      {/* On a phone, under the words only: the people's list is long. */}
      <div className={cn(step === 'who' && 'hidden @min-[34rem]:block')}>
        <PhonePreview message={message} />
      </div>
    </div>
  )
}
