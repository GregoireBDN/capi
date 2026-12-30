import {
  Alert,
  AlertDescription,
  Button,
  Field,
  FieldLabel,
  Input,
  PasswordInput,
  SheetSteps,
} from '@capi/ui'
import { cn } from '@capi/ui/lib/utils'
import {
  DELETE_WORD,
  DELETED_WHEN,
  isDeleteWord,
  LAST_ADMIN,
} from '@capi/shared/profile'
import { Link } from '@tanstack/react-router'
import {
  ArchiveIcon,
  KeyboardIcon,
  Trash2Icon,
  FingerprintIcon,
} from 'lucide-react'
import type { ComponentType, SVGProps } from 'react'
import { useId, useState } from 'react'
import { toast } from '#/lib/toast'
import { profileControllerRemove } from '#/api'
import { SecondFactorStep, useReauthentication } from '#/components/auth'
import { ApiRequestError, unwrap } from '#/lib/queries'
import { needsReauth } from '#/lib/reauth'
import { ROUTES } from '#/lib/routes'

/** Each moment's icon: today in Capi, then the backups (`DELETED_WHEN`). */
const WHEN_ICONS = [Trash2Icon, ArchiveIcon] as const

type Step = 'what' | 'you' | 'type'

const STEPS = [
  { key: 'what', label: 'Effacé', icon: <Trash2Icon className="size-4" /> },
  { key: 'you', label: 'Vous', icon: <FingerprintIcon className="size-4" /> },
  { key: 'type', label: 'Taper', icon: <KeyboardIcon className="size-4" /> },
] as const

/** The step's big round icon. */
function StepIcon({
  icon: Icon,
  tone,
}: {
  icon: ComponentType<SVGProps<SVGSVGElement>>
  tone: 'danger' | 'primary'
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'mx-auto flex size-20 items-center justify-center rounded-full',
        tone === 'danger'
          ? 'bg-destructive/12 text-destructive'
          : 'bg-primary/12 text-primary',
      )}
    >
      <Icon className="size-10" />
    </span>
  )
}

/**
 * Deleting the account in three steps (the owner's « A · Une page, 3
 * étapes »): what goes, Face ID or the password every time (even right
 * after signing in), then typing « SUPPRIMER ». Only then the delete; the
 * API still wants a fresh session (`FreshAuthGuard`), so a last step left
 * open past five minutes goes back to Face ID.
 */
export function DeleteAccountSteps({
  email,
  onDeleted,
}: {
  email: string
  /** Signs out and leaves the page once the account is gone. */
  onDeleted: () => Promise<void>
}) {
  const id = useId()
  const [step, setStep] = useState<Step>('what')
  const [showPassword, setShowPassword] = useState(false)
  const [word, setWord] = useState('')
  const [deleting, setDeleting] = useState(false)
  const reauth = useReauthentication({ email, enabled: step === 'you' })
  const wordOk = isDeleteWord(word)

  // Once Face ID or the password succeeded, on to the last step.
  if (step === 'you' && reauth.confirmed) setStep('type')

  async function deleteAccount() {
    if (!wordOk) return
    setDeleting(true)
    try {
      await unwrap(profileControllerRemove({ throwOnError: false }))
    } catch (error) {
      setDeleting(false)
      if (needsReauth(error)) {
        reauth.reset()
        setStep('you')
      } else if (error instanceof ApiRequestError && error.status === 409) {
        toast.error(LAST_ADMIN)
      } else {
        toast.error('Compte pas supprimé, réessayez')
      }
      return
    }
    await onDeleted()
  }

  return (
    <div className="space-y-6">
      <SheetSteps steps={STEPS} current={step} />
      <div className="card-surface rounded-card px-5 py-8">
        {step === 'what' && (
          <div className="space-y-6 text-center">
            <StepIcon icon={Trash2Icon} tone="danger" />
            <h2 className="text-xl font-semibold">Tout sera effacé</h2>
            <ol className="relative mx-auto w-fit space-y-5 text-left">
              {/* The line from today to the backups' end. */}
              <span
                aria-hidden
                className="bg-border absolute top-4 bottom-4 left-4 w-0.5 -translate-x-1/2"
              />
              {DELETED_WHEN.map(({ figure, caption, now }, index) => {
                const Icon = WHEN_ICONS[index]
                return (
                  <li
                    key={caption}
                    className="relative flex items-center gap-3"
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'relative flex size-8 shrink-0 items-center justify-center rounded-full',
                        now
                          ? 'bg-destructive text-white'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="whitespace-nowrap">
                      <span className="block text-base font-semibold">
                        {figure}
                      </span>
                      <span className="text-muted-foreground block text-sm">
                        {caption}
                      </span>
                    </span>
                  </li>
                )
              })}
            </ol>
            <div className="space-y-2 pt-2">
              <Button
                variant="danger"
                className="w-full"
                onClick={() => {
                  reauth.reset()
                  setShowPassword(false)
                  setStep('you')
                }}
              >
                Continuer
              </Button>
              <Button variant="secondary" ghost className="w-full" asChild>
                <Link to={ROUTES.settingsAccount}>Annuler</Link>
              </Button>
            </div>
          </div>
        )}

        {step === 'you' && (
          <div className="space-y-6 text-center">
            <StepIcon icon={FingerprintIcon} tone="primary" />
            <h2 className="text-xl font-semibold">C’est bien vous ?</h2>
            {reauth.challenge ? (
              <SecondFactorStep
                challenge={reauth.challenge}
                onSignedIn={reauth.secondStepDone}
                onRestart={reauth.secondStepExpired}
              />
            ) : (
              <div className="space-y-2 pt-2">
                {reauth.canUsePasskey && (
                  <Button
                    className="w-full"
                    loading={reauth.pending === 'passkey'}
                    disabled={reauth.pending === 'password'}
                    onClick={() => void reauth.confirmWithPasskey()}
                  >
                    <FingerprintIcon />
                    Cet appareil
                  </Button>
                )}
                {reauth.canUsePasskey && !showPassword ? (
                  <Button
                    variant="secondary"
                    ghost
                    className="w-full"
                    onClick={() => setShowPassword(true)}
                  >
                    Mot de passe
                  </Button>
                ) : (
                  <form
                    method="post"
                    noValidate
                    onSubmit={(event) => void reauth.confirmWithPassword(event)}
                    className="space-y-4 text-left"
                  >
                    {/* Lets the password manager match the account. */}
                    <input
                      type="email"
                      name="username"
                      autoComplete="username"
                      value={email}
                      readOnly
                      hidden
                    />
                    <Field>
                      <FieldLabel htmlFor={`${id}-password`}>
                        Mot de passe
                      </FieldLabel>
                      <PasswordInput
                        id={`${id}-password`}
                        autoComplete="current-password"
                        value={reauth.password}
                        onChange={(event) =>
                          reauth.setPassword(event.target.value)
                        }
                      />
                    </Field>
                    <Button
                      type="submit"
                      variant={reauth.canUsePasskey ? 'secondary' : 'primary'}
                      outline={reauth.canUsePasskey}
                      className="w-full"
                      loading={reauth.pending === 'password'}
                      disabled={reauth.pending === 'passkey'}
                    >
                      Confirmer
                    </Button>
                  </form>
                )}
                {reauth.error && (
                  <Alert variant="destructive" className="text-left">
                    <AlertDescription>{reauth.error}</AlertDescription>
                  </Alert>
                )}
              </div>
            )}
          </div>
        )}

        {step === 'type' && (
          <form
            noValidate
            className="space-y-6 text-center"
            onSubmit={(event) => {
              event.preventDefault()
              void deleteAccount()
            }}
          >
            <StepIcon icon={KeyboardIcon} tone="danger" />
            <h2 className="text-xl font-semibold">
              <label htmlFor={`${id}-word`}>
                Tapez <span className="text-destructive">{DELETE_WORD}</span>
              </label>
            </h2>
            <Input
              id={`${id}-word`}
              value={word}
              onChange={(event) => setWord(event.target.value)}
              autoComplete="off"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              className="text-center tracking-widest uppercase"
            />
            <Button
              type="submit"
              variant="danger"
              className="w-full"
              disabled={!wordOk}
              loading={deleting}
            >
              Supprimer définitivement
            </Button>
          </form>
        )}
      </div>
    </div>
  )
}
