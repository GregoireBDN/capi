import {
  Button,
  Field,
  FieldError,
  FieldLabel,
  Input,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetSteps,
  SheetTitle,
  useIsMobile,
} from '@capi/ui'
import {
  CheckIcon,
  CopyIcon,
  DownloadIcon,
  KeyRoundIcon,
  ShieldCheckIcon,
} from 'lucide-react'
import { useId } from 'react'
import { ReauthSheet } from '#/components/auth'
import { useRecoveryKey } from './use-recovery-key'

const STEPS = [
  { key: 'create', label: 'Créer', icon: <KeyRoundIcon /> },
  { key: 'keep', label: 'Ranger', icon: <DownloadIcon /> },
  { key: 'check', label: 'Vérifier', icon: <CheckIcon /> },
] as const

/**
 * « Clé de secours » (ADR 0011 B1, #745): the one key that opens the user's
 * encrypted data if they forget their password. Three steps: make it (a
 * fresh sign-in, asked again if too old), keep it (copy or save as a file),
 * type it back. Until it is typed back the app asks again at each visit.
 * The key is held only in this component's state, never stored.
 */
export function RecoveryKeySheet({
  open,
  onOpenChange,
  email,
  replaces = false,
  onLater,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  email: string
  /** A key is already kept: the new one replaces it, said before making it. */
  replaces?: boolean
  /** Shown on the first step: puts it off until the next visit. */
  onLater?: () => void
}) {
  const isMobile = useIsMobile()
  const id = useId()
  const {
    step,
    recoveryKey,
    typed,
    setTyped,
    error,
    pending,
    create,
    copy,
    save,
    check,
    show,
    forget,
    reauth,
    setReauth,
  } = useRecoveryKey({
    words: {
      notMade: 'La clé n’a pas pu être créée. Réessayez.',
      notChecked: 'Non vérifiée. Réessayez.',
      kept: 'Clé de secours rangée',
    },
    onKept: () => close(false),
  })

  function close(next: boolean) {
    // Forgotten with the sheet: a new one is made next time.
    if (!next) forget()
    onOpenChange(next)
  }

  return (
    <>
      <Sheet open={open} onOpenChange={close}>
        <SheetContent
          side={isMobile ? 'bottom' : 'center'}
          showCloseButton={step !== 'keep'}
        >
          <div className="flex flex-col gap-5 px-4 pt-6 pb-5">
            <div className="flex flex-col items-center gap-2 text-center">
              <span
                aria-hidden
                className="bg-primary/12 text-primary flex size-12 items-center justify-center rounded-full [&_svg]:size-6"
              >
                <ShieldCheckIcon />
              </span>
              <SheetTitle className="font-heading text-xl font-semibold tracking-tight">
                Clé de secours
              </SheetTitle>
              <SheetDescription className="text-muted-foreground text-sm text-balance">
                {step === 'create'
                  ? 'Mot de passe oublié ? Elle seule rouvre vos libellés et vos notes.'
                  : step === 'keep'
                    ? 'Gardez-la hors de Capi : gestionnaire de mots de passe ou papier.'
                    : 'Retapez-la ou collez-la.'}
              </SheetDescription>
            </div>

            <SheetSteps steps={STEPS} current={step} />

            {step === 'create' && (
              <div className="flex flex-col gap-2">
                {replaces && (
                  <p className="text-warning-foreground dark:text-warning text-center text-sm font-medium">
                    Elle remplace l’ancienne, qui ne marchera plus.
                  </p>
                )}
                <Button
                  size="lg"
                  className="w-full"
                  loading={pending}
                  onClick={() => void create()}
                >
                  {replaces ? 'Nouvelle clé' : 'Créer ma clé'}
                </Button>
                {onLater && (
                  <Button
                    variant="secondary"
                    link
                    size="sm"
                    className="touch-hitbox self-center"
                    onClick={() => {
                      onLater()
                      close(false)
                    }}
                  >
                    Plus tard
                  </Button>
                )}
              </div>
            )}

            {step === 'keep' && recoveryKey && (
              <div className="flex flex-col gap-3">
                <p
                  data-testid="recovery-key"
                  className="raised-surface grid grid-cols-4 gap-x-3 gap-y-2 rounded-2xl px-4 py-4 text-center font-mono text-base font-semibold tracking-wider select-all"
                >
                  {recoveryKey.split('-').map((group, index) => (
                    <span key={index}>{group}</span>
                  ))}
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="secondary" onClick={() => void copy()}>
                    <CopyIcon />
                    Copier
                  </Button>
                  <Button variant="secondary" onClick={save}>
                    <DownloadIcon />
                    Fichier
                  </Button>
                </div>
                <Button
                  size="lg"
                  className="w-full"
                  onClick={() => show('check')}
                >
                  Je l’ai rangée
                </Button>
              </div>
            )}

            {step === 'check' && (
              <form
                noValidate
                className="flex flex-col gap-3"
                onSubmit={(event) => {
                  event.preventDefault()
                  void check()
                }}
              >
                <Field data-invalid={!!error}>
                  <FieldLabel htmlFor={`${id}-typed`} className="sr-only">
                    Clé de secours
                  </FieldLabel>
                  <Input
                    id={`${id}-typed`}
                    value={typed}
                    onChange={(event) => setTyped(event.target.value)}
                    autoComplete="off"
                    autoCapitalize="characters"
                    spellCheck={false}
                    placeholder="XXXX-XXXX-…"
                    className="font-mono"
                    aria-invalid={!!error}
                  />
                  {error && <FieldError>{error}</FieldError>}
                </Field>
                <Button
                  type="submit"
                  size="lg"
                  className="w-full"
                  loading={pending}
                  disabled={typed.trim().length === 0}
                >
                  Vérifier
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  link
                  size="sm"
                  className="touch-hitbox self-center"
                  onClick={() => show('keep')}
                >
                  La revoir
                </Button>
              </form>
            )}

            {step === 'create' && error && (
              <p role="alert" className="text-destructive text-center text-sm">
                {error}
              </p>
            )}
          </div>
        </SheetContent>
      </Sheet>
      <ReauthSheet
        open={reauth}
        onOpenChange={setReauth}
        email={email}
        purpose="créer votre clé de secours"
        continueLabel="Créer ma clé"
        continueDescription="Identité confirmée."
        onContinue={() => {
          setReauth(false)
          void create()
        }}
      />
    </>
  )
}
