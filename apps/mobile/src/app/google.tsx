import { useQuery } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { Platform, View } from 'react-native'
import { Failure } from '#/auth/AuthFrame'
import { askGoogleLink, linkGoogle } from '#/auth/google'
import { googleLinkFailure } from '#/auth/google-answer'
import type { GoogleStep } from '#/auth/google-answer'
import { GoogleMark } from '#/auth/GoogleMark'
import { Identity } from '#/auth/Identity'
import { useFresh } from '#/auth/use-fresh'
import { PanelPage } from '#/budget/PanelPage'
import { haptic } from '#/lib/haptics'
import { refusal } from '#/lib/refusal'
import { useTheme } from '#/lib/theme'
import {
  identitiesChanged,
  identitiesQuery,
  unlinkGoogle,
} from '#/settings/security-queries'
import { Button } from '#/ui/Button'
import { LoadError } from '#/ui/LoadError'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast } from '#/ui/Toast'

const MARK = 88
const NOT_FOUND = 404

/**
 * Sécurité › « Google », a half panel (#1520), the web's own: Google's mark,
 * then « Lier mon compte Google » or « Délier ». Linking opens Google in the
 * iPhone's sign-in window, which shares no cookie with the app: Google says
 * who is there, then this app's session links, with the secret it kept. The
 * API wants a sign-in of the last five minutes for both; when it is older
 * the panel asks who is there, then goes on without a second trip to Google.
 */
export default function GooglePanel() {
  const theme = useTheme()
  const identities = useQuery(identitiesQuery)
  // Google is the only provider so far (#897 adds Apple).
  const linked = (identities.data?.length ?? 0) > 0
  const [failure, setFailure] = useState<string | null>(null)
  const [doing, setDoing] = useState<'link' | 'unlink'>('link')
  /** Back from Google: kept while the panel asks who is there. */
  const proof = useRef<GoogleStep | null>(null)
  const fresh = useFresh((error) => {
    proof.current = null
    const status = refusal(error)?.status ?? null
    // Unlinked from another device meanwhile: the panel says so by itself.
    if (doing === 'unlink' && status === NOT_FOUND)
      return void identitiesChanged()
    setFailure(
      doing === 'link'
        ? googleLinkFailure(status)
        : 'Google n’a pas été délié, réessaie',
    )
  })
  const link = () => {
    setFailure(null)
    setDoing('link')
    void fresh.run(async () => {
      const answer = proof.current ?? (await askGoogleLink())
      if (answer === 'cancelled') return
      if (answer === 'failed') {
        haptic.refused()
        return setFailure(googleLinkFailure(null))
      }
      proof.current = answer
      await linkGoogle(answer)
      proof.current = null
      await identitiesChanged()
      haptic.done()
      toast({ text: 'Google lié' })
    })
  }
  const unlink = () => {
    setFailure(null)
    setDoing('unlink')
    void fresh.run(async () => {
      await unlinkGoogle()
      haptic.done()
      toast({ text: 'Google délié' })
    })
  }
  return (
    <Sheet>
      <PanelPage title="Google" foot={40}>
        {fresh.stale ? (
          <Identity
            label={doing === 'link' ? 'Lier Google' : 'Délier Google'}
            onDone={fresh.again}
          />
        ) : (
          <>
            <T color={theme.muted}>Google, puis Face ID ou le mot de passe.</T>
            <View style={{ alignItems: 'center', paddingVertical: 8 }}>
              <View
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={{
                  width: MARK,
                  height: MARK,
                  borderRadius: MARK / 2,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: theme.control,
                }}
              >
                <GoogleMark size={MARK / 2} />
              </View>
            </View>
            {identities.data ? (
              linked ? (
                <Button
                  kind="danger"
                  label="Délier"
                  busy={fresh.busy}
                  onPress={unlink}
                />
              ) : (
                // The browser build has no way back from Google's page.
                Platform.OS !== 'web' && (
                  <Button
                    label="Lier mon compte Google"
                    busy={fresh.busy}
                    onPress={link}
                  />
                )
              )
            ) : (
              identities.isError && (
                <LoadError
                  error={identities.error}
                  busy={identities.isFetching}
                  onRetry={() => void identities.refetch()}
                />
              )
            )}
          </>
        )}
        <Failure>{failure}</Failure>
      </PanelPage>
    </Sheet>
  )
}
