import { RECOVERY_KEY_PREVIEW, RECOVERY_KEY_WORDS } from '@capi/shared/security'
import { Button, FieldError, Input } from '@capi/ui'
import { CopyIcon, DownloadIcon } from 'lucide-react'
import { useId } from 'react'
import { ReauthSheet } from '#/components/auth'
import { putOffRecoveryKey, useRecoveryKey } from '#/components/data-key'
import { StepTitle } from './parts'

/**
 * The welcome's last screen, the recovery key (#1568, the owner,
 * 2026-12-28: part of the welcome and in its design, never a panel over
 * the app; a new user must see why; never in the way). Why in everyday
 * words (« code », never « chiffré ») over the code itself, blurred while
 * it is not made (his choice, « Le code flouté »), then the key's usual
 * steps on the blue: make it, keep it, type it back. « Plus tard » leaves at once and it is not asked
 * again in this visit; the key then waits in Réglages › Sécurité.
 */
export function KeyStep({
  email,
  onDone,
}: {
  email: string
  onDone: () => void
}) {
  const id = useId()
  const key = useRecoveryKey({
    words: {
      notMade: 'Code pas créé, réessaie.',
      kept: 'Code de secours gardé',
      notChecked: 'Pas vérifié, réessaie.',
    },
    onKept: onDone,
  })
  const { step, recoveryKey } = key
  const words = RECOVERY_KEY_WORDS[step]
  return (
    <>
      <StepTitle title={words.title} note={words.note} />
      {step === 'create' && (
        <>
          <div className="card-surface rounded-card space-y-2 p-3 text-center max-[359px]:space-y-1 max-[359px]:p-2">
            <p className="text-muted-foreground text-xs font-semibold">
              {RECOVERY_KEY_PREVIEW.label}
            </p>
            <p
              aria-hidden
              className="grid grid-cols-4 gap-x-3 gap-y-2 py-1 font-mono text-base font-semibold tracking-wider blur-[5px] select-none max-[359px]:gap-x-1 max-[359px]:text-[0.65rem] max-[359px]:tracking-normal"
            >
              {RECOVERY_KEY_PREVIEW.groups.map((group) => (
                <span key={group} className="max-[359px]:nth-[n+5]:hidden">
                  {group}
                </span>
              ))}
            </p>
            <p className="text-sm font-medium text-balance max-[359px]:text-[0.65rem]">
              {RECOVERY_KEY_PREVIEW.about}
            </p>
          </div>
          {key.error && (
            <FieldError className="text-center">{key.error}</FieldError>
          )}
          <div className="mt-auto space-y-2 sm:mt-0">
            <Button
              size="lg"
              fullWidth
              loading={key.pending}
              onClick={() => void key.create()}
            >
              {words.action}
            </Button>
            <Button
              variant="secondary"
              ghost
              fullWidth
              onClick={() => {
                putOffRecoveryKey()
                onDone()
              }}
            >
              {words.other}
            </Button>
          </div>
        </>
      )}
      {step === 'keep' && recoveryKey && (
        <>
          <div className="card-surface rounded-card space-y-3 p-3">
            <p
              data-testid="recovery-key"
              className="grid grid-cols-4 gap-x-3 gap-y-2 py-2 text-center font-mono text-base font-semibold tracking-wider select-all max-[359px]:gap-x-1 max-[359px]:text-[0.65rem] max-[359px]:tracking-normal"
            >
              {recoveryKey.split('-').map((group, index) => (
                <span key={index}>{group}</span>
              ))}
            </p>
            <div className="grid grid-cols-2 gap-2 max-[359px]:[&_button]:px-2 max-[359px]:[&_button]:text-[0.7rem]">
              <Button variant="secondary" onClick={() => void key.copy()}>
                <CopyIcon />
                Copier
              </Button>
              <Button variant="secondary" onClick={key.save}>
                <DownloadIcon />
                Fichier
              </Button>
            </div>
          </div>
          <div className="mt-auto sm:mt-0">
            <Button size="lg" fullWidth onClick={() => key.show('check')}>
              {words.action}
            </Button>
          </div>
        </>
      )}
      {step === 'check' && (
        <form
          noValidate
          className="contents"
          onSubmit={(event) => {
            event.preventDefault()
            void key.check()
          }}
        >
          <div className="card-surface rounded-card space-y-2 p-3">
            <label htmlFor={`${id}-typed`} className="sr-only">
              Code de secours
            </label>
            <Input
              id={`${id}-typed`}
              value={key.typed}
              onChange={(event) => key.setTyped(event.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="XXXX-XXXX-…"
              className="font-mono"
              aria-invalid={!!key.error}
            />
            {key.error && <FieldError>{key.error}</FieldError>}
          </div>
          <div className="mt-auto space-y-2 sm:mt-0">
            <Button
              type="submit"
              size="lg"
              fullWidth
              loading={key.pending}
              disabled={key.typed.trim().length === 0}
            >
              {words.action}
            </Button>
            <Button
              type="button"
              variant="secondary"
              ghost
              fullWidth
              onClick={() => key.show('keep')}
            >
              {words.other}
            </Button>
          </div>
        </form>
      )}
      <ReauthSheet
        open={key.reauth}
        onOpenChange={key.setReauth}
        email={email}
        purpose="créer ton code de secours"
        continueLabel="Créer mon code"
        continueDescription="Identité confirmée."
        onContinue={() => {
          key.setReauth(false)
          void key.create()
        }}
      />
    </>
  )
}
