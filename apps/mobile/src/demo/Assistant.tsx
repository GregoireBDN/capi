import {
  DEMO_BUDGETS,
  DEMO_CATEGORIES,
  DEMO_ENVELOPE,
} from '@capi/shared/guided-demo-figures'
import {
  DEMO_AI,
  DEMO_CHATS,
  DEMO_FIELDS,
} from '@capi/shared/guided-demo-words'
import { formatWholeEuros } from '@capi/shared/money'
import { Check } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { useTheme } from '#/lib/theme'
import { AiLogo, useAiColors } from './AiLogo'
import { CategoryDisc, S, TripDisc } from './parts'
import { useStage } from './use-stage'
import { Bubbles, Coming, Dots, Field, Mine } from './talk-parts'

/** The assistant linked to Capi, in an app of its own. */
export function Assistant() {
  const theme = useTheme()
  const ai = useAiColors()
  const { scene } = useStage()
  return (
    <View
      style={{
        flex: 1,
        paddingHorizontal: 18,
        paddingTop: 14,
        paddingBottom: 16,
        backgroundColor: ai.page,
      }}
    >
      <View
        style={{
          height: 52,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <AiLogo size={44} />
        <S size={22} weight={600} color={ai.ink} style={{ flex: 1 }}>
          {DEMO_AI.name}
        </S>
        <Check size={16} color={theme.good} />
        <S size={14} weight={500} color={theme.good} style={{ marginLeft: -5 }}>
          {DEMO_AI.linked}
        </S>
      </View>
      {scene.said === 0 ? (
        <View
          style={{
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
          }}
        >
          <AiLogo size={104} />
          <S size={20} weight={500} color={ai.ink}>
            {DEMO_AI.hello}
          </S>
        </View>
      ) : (
        <Bubbles>
          {DEMO_CHATS[scene.chat].slice(0, scene.said).map((bubble, at) => (
            <Coming key={at}>
              {bubble.by === 'me' ? (
                <Mine fill={ai.bubble} color={ai.ink}>
                  {bubble.text}
                </Mine>
              ) : (
                bubble.by === 'assistant' && (
                  <AiSays>
                    <S size={17} color={ai.ink}>
                      {bubble.text}
                    </S>
                    {bubble.card === 'budget' && <BudgetCard />}
                    {bubble.card === 'trip' && <TripCard />}
                  </AiSays>
                )
              )}
            </Coming>
          ))}
          {scene.thinking && (
            <Coming>
              <AiSays>
                <Thinks />
              </AiSays>
            </Coming>
          )}
        </Bubbles>
      )}
      <Field
        empty={DEMO_FIELDS.assistant}
        colors={{
          field: ai.bubble,
          text: ai.ink,
          soft: `${ai.ink}99`,
          key: ai.ink,
          onKey: ai.page,
        }}
      />
    </View>
  )
}

/** The three dots, and what it thinks of. */
function Thinks() {
  const ai = useAiColors()
  const { scene } = useStage()
  const next = DEMO_CHATS[scene.chat].at(scene.said)
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Dots color={ai.ink} />
      {next?.by === 'assistant' && next.thinks && (
        <S size={17} color={`${ai.ink}99`}>
          {next.thinks}
        </S>
      )}
    </View>
  )
}

const AiSays = ({ children }: { children: ReactNode }) => (
  <View style={{ flexDirection: 'row', gap: 10, paddingBottom: 4 }}>
    <AiLogo size={34} />
    <View style={{ flex: 1, paddingTop: 6 }}>{children}</View>
  </View>
)

function AiCard({ children }: { children: ReactNode }) {
  const theme = useTheme()
  const ai = useAiColors()
  return (
    <View
      style={{
        marginTop: 10,
        borderRadius: 18,
        paddingHorizontal: 14,
        paddingVertical: 6,
        backgroundColor: ai.card,
        boxShadow: theme.shadow,
      }}
    >
      {children}
    </View>
  )
}

/** A line of a card: what it is, and its amount. */
function CardLine({
  disc,
  label,
  amount,
}: {
  disc: ReactNode
  label: string
  amount: string
}) {
  const ai = useAiColors()
  return (
    <View
      style={{
        minHeight: 48,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
      }}
    >
      {disc}
      <S size={17} color={ai.ink} style={{ flex: 1 }}>
        {label}
      </S>
      <S size={17} weight={600} tabular color={ai.ink}>
        {amount}
      </S>
    </View>
  )
}

const BudgetCard = () => (
  <AiCard>
    {DEMO_BUDGETS.map(({ category, limitCents }) => (
      <CardLine
        key={category}
        disc={<CategoryDisc of={category} />}
        label={DEMO_CATEGORIES[category].name}
        amount={formatWholeEuros(limitCents)}
      />
    ))}
  </AiCard>
)

/** The trip's budget, expense by expense. */
const TripCard = () => (
  <AiCard>
    {DEMO_ENVELOPE.lines.map(({ label, icon, cents }) => (
      <CardLine
        key={label}
        disc={<TripDisc icon={icon} />}
        label={label}
        amount={formatWholeEuros(cents)}
      />
    ))}
  </AiCard>
)
