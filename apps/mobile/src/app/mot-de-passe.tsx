import {
  BREACHED_PASSWORD_LABEL,
  isBreachedPassword,
  newPasswordProblem,
} from '@capi/shared/password'
import { router } from 'expo-router'
import { Asterisk, KeyRound, Unplug } from 'lucide-react-native'
import { useState } from 'react'
import { Failure } from '#/auth/AuthFrame'
import { authFailure } from '#/auth/failure'
import { Identity } from '#/auth/Identity'
import { useFresh } from '#/auth/use-fresh'
import { PanelPage } from '#/budget/PanelPage'
import { haptic } from '#/lib/haptics'
import { useModules } from '#/lib/queries'
import { refusalOf } from '#/lib/refusal'
import { useTheme } from '#/lib/theme'
import { changePassword } from '#/settings/security-queries'
import { Card } from '#/ui/Card'
import { SaveDock } from '#/ui/KeyboardDock'
import { SwitchRow } from '#/ui/SettingRow'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { TextField } from '#/ui/TextField'
import { toast } from '#/ui/Toast'

const WRONG_CURRENT = 'Current password is incorrect'
const SAME = 'New password must differ from the current one'

/**
 * Sécurité › « Mot de passe », a half panel: the current one, the new one
 * twice. Every other session is ended; this one stays signed in. The API
 * also wants a sign-in of the last five minutes: when it is older, the
 * panel asks who is there, then sends the same values again.
 */
export default function PasswordPanel() {
  const theme = useTheme()
  // No trace of AI while « Assistant IA » is off (#1053).
  const assistant = useModules()('assistant')
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [cut, setCut] = useState(false)
  const [tried, setTried] = useState(false)
  const [refused, setRefused] = useState<{
    current?: string
    next?: string
    all?: string
  }>({})
  const letGo = useUnsaved(current + next + confirm !== '')
  const fresh = useFresh((error) => {
    const said = refusalOf(error)?.apiMessage ?? ''
    if (said.includes(WRONG_CURRENT))
      setRefused({ current: 'Mot de passe actuel incorrect' })
    else if (isBreachedPassword(said))
      setRefused({ next: BREACHED_PASSWORD_LABEL })
    else if (said.includes(SAME))
      setRefused({ next: 'Choisis-en un différent de l’actuel' })
    else setRefused({ all: authFailure(error, 'Mot de passe pas changé') })
  })
  const problems = {
    current: current ? undefined : 'Mot de passe actuel requis',
    next:
      newPasswordProblem(next) ??
      (next === current ? 'Choisis-en un différent de l’actuel' : undefined),
    confirm: confirm === next ? undefined : 'Les deux ne correspondent pas',
  }
  const save = () => {
    setTried(true)
    setRefused({})
    if (problems.current || problems.next || problems.confirm)
      return haptic.refused()
    void fresh.run(async () => {
      await changePassword({
        currentPassword: current,
        newPassword: next,
        revokeAccessTokens: cut,
      })
      haptic.done()
      toast({ text: 'Mot de passe changé, autres appareils déconnectés' })
      letGo()
      router.back()
    })
  }
  const shown = (problem?: string) => (tried ? problem : undefined)
  return (
    <Sheet>
      <PanelPage title="Mot de passe" foot={150}>
        {fresh.stale ? (
          <Identity label="Changer le mot de passe" onDone={fresh.again} />
        ) : (
          <>
            <TextField
              icon={KeyRound}
              label="Mot de passe actuel"
              secret
              value={current}
              onChange={setCurrent}
              error={refused.current ?? shown(problems.current)}
              autoCapitalize="none"
              autoComplete="current-password"
              textContentType="password"
            />
            <TextField
              icon={Asterisk}
              label="Nouveau mot de passe"
              secret
              value={next}
              onChange={setNext}
              hint="Au moins 12 caractères"
              error={refused.next ?? shown(problems.next)}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
            />
            <TextField
              icon={Asterisk}
              label="Encore une fois"
              secret
              value={confirm}
              onChange={setConfirm}
              error={shown(problems.confirm)}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
            />
            <Card style={{ paddingHorizontal: 14, paddingVertical: 4 }}>
              <SwitchRow
                icon={Unplug}
                color={theme.chart4}
                label={
                  assistant ? 'Couper aussi Claude' : 'Couper aussi les scripts'
                }
                value={cut}
                onChange={setCut}
              />
            </Card>
          </>
        )}
      </PanelPage>
      {!fresh.stale && (
        <SaveDock
          label="Changer le mot de passe"
          busy={fresh.busy}
          onSave={save}
          above={<Failure>{refused.all ?? null}</Failure>}
        />
      )}
    </Sheet>
  )
}
