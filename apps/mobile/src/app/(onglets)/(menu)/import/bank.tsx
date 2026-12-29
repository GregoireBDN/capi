import { router, useLocalSearchParams } from 'expo-router'
import { Landmark } from 'lucide-react-native'
import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Platform, View } from 'react-native'
import { bankAnswer } from '#/bank/answer'
import { openBank, saveAnswer } from '#/bank/consent'
import { useTheme } from '#/lib/theme'
import { welcomeBank, welcomeOpens } from '#/lib/welcome'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { T } from '#/ui/T'

/**
 * `/import/bank`, the web's own address (#1502): where a bank's answer
 * lands when the iPhone's browser sheet did not bring it back itself: a
 * link that opens the app, or a browser build, which leaves for the bank
 * like the web app. Saves the consent, then shows Relevés under the bank's
 * panel.
 */
export default function BankReturn() {
  const theme = useTheme()
  const { state, code } = useLocalSearchParams<{
    state?: string
    code?: string
  }>()
  const sent = useRef(false)
  const [refused, setRefused] = useState(false)
  useEffect(() => {
    // A code is good once: never sent twice.
    if (sent.current) return
    sent.current = true
    // A browser reads the address as written: its router would turn a code
    // made of digits into a number.
    const answer =
      Platform.OS === 'web'
        ? bankAnswer(window.location.href)
        : state
          ? { state, code: code ?? null }
          : null
    void saveAnswer(answer, (id) => {
      // Asked from the welcome (a browser build): its accounts are shown there.
      if (welcomeBank(id)) {
        welcomeOpens()
        return router.replace('/bienvenue')
      }
      // Relevés instead of this page, under the bank's panel.
      router.replace('/import')
      openBank(id)
    }).then((saved) => setRefused(!saved))
    // Once, with the answer the page opened on.
  }, [])
  return (
    <Screen>
      <PageHeader
        title="Ma banque"
        icon={Landmark}
        back={{ label: 'Relevés', href: '/import' }}
      />
      {refused ? (
        <Card style={{ padding: 22, gap: 16 }}>
          <T weight={600} style={{ textAlign: 'center' }}>
            Banque non reliée
          </T>
          <Button
            label="Revenir aux relevés"
            onPress={() => router.replace('/import')}
          />
        </Card>
      ) : (
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel="Votre banque répond…"
          style={{ padding: 40, gap: 14, alignItems: 'center' }}
        >
          <ActivityIndicator color={theme.muted} />
          <T color={theme.muted}>Votre banque répond…</T>
        </View>
      )}
    </Screen>
  )
}
