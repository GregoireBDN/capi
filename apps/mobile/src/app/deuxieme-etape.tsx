import { groupSecret, secondStepLines } from '@capi/shared/security'
import { SECOND_STEP_TITLE } from '@capi/shared/security-list'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import {
  Check,
  ListOrdered,
  Mail,
  Fingerprint,
  Share2,
  Smartphone,
} from 'lucide-react-native'
import type { LucideIcon } from 'lucide-react-native'
import { useState } from 'react'
import { Linking, View } from 'react-native'
import type { TotpSetupDto } from '#/api/types.gen'
import { Failure } from '#/auth/AuthFrame'
import { authFailure } from '#/auth/failure'
import { Identity } from '#/auth/Identity'
import { useFresh } from '#/auth/use-fresh'
import { PanelPage } from '#/ui/PanelPage'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { mix, useTheme } from '#/lib/theme'
import {
  confirmTotp,
  newRecoveryCodes,
  removeTotp,
  secondFactorQuery,
  setupTotp,
} from '#/settings/security-queries'
import { shareText } from '#/lib/share-text'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { CodeBoxes } from '#/ui/CodeBoxes'
import { Disc } from '#/ui/Disc'
import { Row } from '#/ui/Row'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { toast, toastFailed } from '#/ui/Toast'

type Line = ReturnType<typeof secondStepLines>['email']

/**
 * One way: its disc, its name, a few words saying what it is, then « Actif »
 * or its key in a word (the owner, 2026-12-25: names alone were not clear).
 * Without `onPress` the key is not offered here (Face ID is added on the web).
 */
function Way({
  icon,
  color,
  label,
  line,
  onPress,
}: {
  icon: LucideIcon
  color: string
  label: string
  line: Line
  onPress?: () => void
}) {
  const theme = useTheme()
  const key = onPress ? line.key : undefined
  const word = key?.label ?? (line.on ? 'Actif' : 'Sur le web')
  return (
    <Row
      leading={<Disc icon={icon} color={color} solid />}
      title={label}
      subtitle={line.on && key ? `Actif · ${line.hint}` : line.hint}
      amount={
        !key && line.on ? (
          <View
            style={{
              minHeight: 30,
              borderRadius: 15,
              paddingHorizontal: 12,
              justifyContent: 'center',
              backgroundColor: mix(theme.primary, theme.panel, 0.13),
            }}
          >
            <T size={15} weight={600} color={theme.primary}>
              Actif
            </T>
          </View>
        ) : (
          <T
            size={16.5}
            weight={key?.main ? 600 : 400}
            color={key?.main ? theme.primary : theme.muted}
            numberOfLines={1}
          >
            {word}
          </T>
        )
      }
      onPress={onPress}
    />
  )
}

/**
 * Adding the app: « Ouvrir l’app d’authentification » (the `otpauth://`
 * link: the iPhone's Passwords app, Google Authenticator…), or the key to
 * type in, then the app's first code.
 */
function AddApp({
  setup,
  onAdded,
}: {
  setup: TotpSetupDto
  onAdded: (codes: string[] | null) => void
}) {
  const theme = useTheme()
  const [failure, setFailure] = useState<string | null>(null)
  const check = async (code: string) => {
    setFailure(null)
    try {
      onAdded(await confirmTotp(code))
      return true
    } catch (error) {
      haptic.refused()
      setFailure(authFailure(error, 'Code incorrect'))
      return false
    }
  }
  return (
    <>
      <Button
        icon={Smartphone}
        label="Ouvrir l’app d’authentification"
        onPress={() => {
          haptic.open()
          void Linking.openURL(setup.uri).catch(() =>
            toastFailed('Pas d’app de codes trouvée'),
          )
        }}
      />
      <View style={{ alignItems: 'center', gap: 4 }}>
        <T size={16} color={theme.muted}>
          ou la clé à taper
        </T>
        <T
          size={17}
          weight={500}
          tabular
          selectable
          style={{ textAlign: 'center' }}
        >
          {groupSecret(setup.secret)}
        </T>
      </View>
      <CodeBoxes label="Code de l’app" onComplete={check} />
      <Failure>{failure}</Failure>
    </>
  )
}

/** The ten recovery codes, shown once: keep them, then « C’est noté ». */
function Codes({ codes, onDone }: { codes: string[]; onDone: () => void }) {
  const theme = useTheme()
  return (
    <>
      <T color={theme.muted} style={{ textAlign: 'center' }}>
        Chacun sert une fois. Ils ne seront plus affichés.
      </T>
      <Card
        accessibilityLabel="Codes de récupération"
        style={{
          padding: 16,
          flexDirection: 'row',
          flexWrap: 'wrap',
          rowGap: 10,
        }}
      >
        {codes.map((code) => (
          <T
            key={code}
            size={17}
            weight={500}
            tabular
            selectable
            style={{ width: '50%', textAlign: 'center' }}
          >
            {code}
          </T>
        ))}
      </Card>
      <Button
        icon={Share2}
        label="Garder les codes"
        onPress={() => {
          haptic.open()
          void shareText(codes.join('\n'))
        }}
      />
      <Button kind="quiet" icon={Check} label="C’est noté" onPress={onDone} />
    </>
  )
}

/**
 * Sécurité › « Code à la connexion », a half panel (#566): the ways through the
 * second step, one row each: the email (always), the authenticator app,
 * Face ID (the passkeys, #1351) and the recovery codes. Adding or removing
 * the app and new codes need a sign-in of the last five minutes. Adding the
 * app and the codes are pages of this panel, never a panel over it.
 */
export default function SecondStepPanel() {
  const theme = useTheme()
  const status = useQuery(secondFactorQuery).data
  const lines = secondStepLines(status)
  const [setup, setSetup] = useState<TotpSetupDto | null>(null)
  const [codes, setCodes] = useState<string[] | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const fresh = useFresh((error) =>
    setFailure(authFailure(error, 'Pas changé, réessaie')),
  )
  const run = (work: () => Promise<void>) => {
    setFailure(null)
    void fresh.run(work)
  }
  const title = codes
    ? 'Codes de récupération'
    : setup
      ? 'Authentificateur'
      : SECOND_STEP_TITLE
  const back =
    setup && !codes
      ? { label: 'Retour aux moyens', onPress: () => setSetup(null) }
      : undefined
  return (
    <Sheet>
      <PanelPage title={title} back={back} foot={40}>
        {fresh.stale ? (
          <Identity onDone={fresh.again} />
        ) : codes ? (
          <Codes
            codes={codes}
            onDone={() => {
              haptic.done()
              router.back()
            }}
          />
        ) : setup ? (
          <AddApp
            setup={setup}
            onAdded={(made) => {
              haptic.done()
              toast({ text: 'Authentificateur ajouté' })
              setSetup(null)
              if (made) setCodes(made)
            }}
          />
        ) : (
          <Card
            accessibilityLabel={SECOND_STEP_TITLE}
            style={{ paddingVertical: 4, opacity: fresh.busy ? 0.5 : 1 }}
          >
            <Way
              icon={Mail}
              color={theme.chart1}
              label="Email"
              line={lines.email}
            />
            <Way
              icon={Smartphone}
              color={theme.chart7}
              label="Authentificateur"
              line={lines.totp}
              onPress={() =>
                status?.totp
                  ? ask({
                      title: 'Retirer l’authentificateur ?',
                      about: 'Les codes viendront par email.',
                      action: 'Retirer',
                      cancel: 'Annuler',
                      run: () =>
                        run(async () => {
                          await removeTotp()
                          haptic.done()
                          toast({ text: 'Authentificateur retiré' })
                        }),
                    })
                  : run(async () => setSetup(await setupTotp()))
              }
            />
            <Way
              icon={Fingerprint}
              color={theme.primary}
              label="Sans mot de passe"
              line={lines.faceId}
            />
            <Way
              icon={ListOrdered}
              color={theme.chart4}
              label="Codes de récupération"
              line={lines.codes}
              onPress={() =>
                run(async () => setCodes(await newRecoveryCodes()))
              }
            />
          </Card>
        )}
        <Failure>{failure}</Failure>
      </PanelPage>
    </Sheet>
  )
}
