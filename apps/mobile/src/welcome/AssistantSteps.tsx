import type { AssistantId } from '@capi/shared/assistants'
import type { WelcomeStep } from '@capi/shared/welcome'
import {
  WELCOME_ASKS,
  WELCOME_ASSISTANTS,
  WELCOME_CONNECT,
  WELCOME_SOON,
} from '@capi/shared/welcome-assistant'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Check, Share2 } from 'lucide-react-native'
import { View, useWindowDimensions } from 'react-native'
import { AssistantLogo } from '#/assistants/AssistantLogo'
import { Shown, Steps } from '#/assistants/Bits'
import { connectorAddressQuery } from '#/assistants/queries'
import { useAccesses } from '#/assistants/use-accesses'
import { Failure } from '#/auth/AuthFrame'
import { useAttempt } from '#/auth/use-attempt'
import { haptic } from '#/lib/haptics'
import { shareText } from '#/lib/share-text'
import { useTheme } from '#/lib/theme'
import { radii } from '#/lib/tokens'
import { switchModuleTo } from '#/settings/queries'
import { Button } from '#/ui/Button'
import { Card } from '#/ui/Card'
import { Press } from '#/ui/Press'
import { T } from '#/ui/T'
import { useInk } from './ink'
import { Key, Title } from './parts'
import { Foot, KeyPair, Rise } from './Stage'

interface StepsProps {
  /** No screen after them: their key reads « C’est parti ». */
  last: boolean
  onGo: (step: WelcomeStep) => void
  onDone: () => void
}

/** The two screens of « Demande à ton IA »; nothing on any other step. */
export function AssistantSteps({
  step,
  ...props
}: StepsProps & { step: WelcomeStep }) {
  if (step === 'assistant') return <AssistantStep {...props} />
  if (step === 'connect') return <ConnectStep {...props} />
  return null
}

/** Whether an assistant is linked; always false while the module is off. */
function useLinked() {
  const { states } = useAccesses()
  return (id: AssistantId) =>
    states.some((state) => state.assistant.id === id && state.connected)
}

/**
 * « Demande à ton IA » (#1910, the web's own screen): what one can ask, then
 * the assistants, one a line. Only those seen working go on, the others say
 * « Bientôt disponible ». Choosing one switches « Assistant IA » on.
 */
function AssistantStep({ last, onGo, onDone }: StepsProps) {
  const ink = useInk()
  const linked = useLinked()
  const { busy, failure, run } = useAttempt()
  const choose = () =>
    void run(async () => {
      await switchModuleTo('assistant', true)
      onGo('connect')
    }, 'Pas enregistré, réessaie')
  return (
    <>
      <Rise at={0}>
        <Title small title="Demande à ton IA" />
      </Rise>
      <Rise at={1}>
        <View style={{ gap: 8, alignItems: 'flex-end', paddingVertical: 8 }}>
          {WELCOME_ASKS.map((ask) => (
            <View
              key={ask}
              style={{
                paddingHorizontal: 15,
                paddingVertical: 10,
                borderRadius: 20,
                borderBottomRightRadius: 6,
                backgroundColor: ink.veil,
              }}
            >
              <T size={17} weight={500} color={ink.text}>
                {ask}
              </T>
            </View>
          ))}
        </View>
      </Rise>
      <Rise at={2}>
        <View style={{ gap: 8 }}>
          {WELCOME_ASSISTANTS.map(({ id, name, ready }) => (
            <AssistantRow
              key={id}
              id={id}
              name={name}
              ready={ready}
              linked={linked(id)}
              busy={busy}
              onPress={choose}
            />
          ))}
        </View>
      </Rise>
      <Failure>{failure}</Failure>
      <Keys
        on={last ? 'C’est parti' : 'Continuer'}
        onBack={() => onGo('worth')}
        onDone={onDone}
      />
    </>
  )
}

function AssistantRow({
  id,
  name,
  ready,
  linked,
  busy,
  onPress,
}: {
  id: AssistantId
  name: string
  ready: boolean
  linked: boolean
  busy: boolean
  onPress: () => void
}) {
  const theme = useTheme()
  const ink = useInk()
  const narrow = useWindowDimensions().width < 360
  const words = ready ? (linked ? ', relié' : '') : `, ${WELCOME_SOON}`
  return (
    <Press
      sink={0.98}
      disabled={!ready || busy}
      accessibilityLabel={`${name}${words}`}
      accessibilityState={{ disabled: !ready, busy }}
      onPress={() => {
        haptic.open()
        onPress()
      }}
      style={{
        minHeight: 64,
        borderRadius: radii.card,
        paddingHorizontal: 12,
        gap: 13,
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: ready ? theme.card : ink.veil,
        boxShadow: ready ? theme.shadow : undefined,
      }}
    >
      <AssistantLogo id={id} size={42} connected={linked} />
      <T
        size={narrow ? 17 : 19}
        weight={600}
        numberOfLines={1}
        color={ready ? undefined : ink.text}
        style={{ flex: 1 }}
      >
        {name}
      </T>
      {ready ? (
        <RowEnd linked={linked} />
      ) : (
        <T size={narrow ? 13 : 14.5} weight={500} color={ink.text}>
          {WELCOME_SOON}
        </T>
      )}
    </Press>
  )
}

function RowEnd({ linked }: { linked: boolean }) {
  const theme = useTheme()
  const Icon = linked ? Check : ArrowRight
  return <Icon size={20} color={theme.primary} strokeWidth={2.6} />
}

/**
 * Linking Claude, from a computer: the address is handed to the share sheet,
 * to be sent there; then it says it is done.
 */
function ConnectStep({ last, onGo, onDone }: StepsProps) {
  const theme = useTheme()
  const linked = useLinked()('claude')
  const address = useQuery(connectorAddressQuery)
  return (
    <>
      <Rise at={0}>
        <Title
          small
          title={linked ? WELCOME_CONNECT.done : WELCOME_CONNECT.title}
        />
      </Rise>
      <Rise at={1}>
        <Card style={{ padding: 16, gap: 16 }}>
          <Steps steps={WELCOME_CONNECT.steps} />
          {address.data ? (
            <>
              <Shown label={WELCOME_CONNECT.address}>{address.data}</Shown>
              <Button
                kind="quiet"
                icon={Share2}
                label="Envoyer l’adresse"
                onPress={() => {
                  haptic.open()
                  void shareText(address.data ?? '')
                }}
              />
            </>
          ) : (
            !address.isPending && (
              <T size={16} color={theme.muted}>
                {WELCOME_CONNECT.off}
              </T>
            )
          )}
        </Card>
      </Rise>
      <Keys
        on={last ? 'C’est parti' : 'Continuer'}
        onBack={() => onGo('assistant')}
        onDone={onDone}
      />
    </>
  )
}

/** The way back on the left, the way on beside it. */
function Keys({
  on,
  onBack,
  onDone,
}: {
  on: string
  onBack: () => void
  onDone: () => void
}) {
  return (
    <Foot>
      <KeyPair
        back={<Key quiet label="Retour" onPress={onBack} />}
        on={<Key label={on} onPress={onDone} />}
      />
    </Foot>
  )
}
