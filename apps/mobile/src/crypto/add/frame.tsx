import type { LucideIcon } from 'lucide-react-native'
import { createContext, useContext } from 'react'
import type { ReactNode } from 'react'
import { View } from 'react-native'
import { MoneyPage } from '#/amount/MoneyPage'
import { haptic } from '#/lib/haptics'
import { BlueContext } from '#/steps/ink'
import { Foot, KeyPair, Rise } from '#/steps/layout'
import { Key, Title } from '#/steps/parts'
import { Button } from '#/ui/Button'
import { KeyboardDock, useDockRoom } from '#/ui/KeyboardDock'
import { PanelPage } from '#/ui/PanelPage'
import { backTo } from '#/ui/PanelTop'

/**
 * Where « Ajouter des cryptos » is shown (#1954): a screen of its own (the
 * first steps), or the page's panel, whose top has the title and ‹.
 */
const PanelContext = createContext(false)

export const InPanel = ({ children }: { children: ReactNode }) => (
  <PanelContext value={true}>
    <BlueContext value={false}>{children}</BlueContext>
  </PanelContext>
)

export const useInPanel = () => useContext(PanelContext)

interface AddPageProps {
  /** Empty where a figure takes its place. */
  title: string
  /** A few words under it. */
  note?: string
  /** Its place's logo, before the title. */
  mark?: ReactNode
  /** One screen back; none on the first of a panel. */
  onBack?: () => void
  /** At the end of a panel's top (« Ouvrir » the platform's site). */
  action?: ReactNode
  /** A `MoneyCard` says it: in a panel, no title above it. */
  card?: boolean
  children: ReactNode
}

/** A key at the foot of a screen. */
export interface AddKey {
  label: string
  onPress: () => void
  disabled?: boolean
  busy?: boolean
  icon?: LucideIcon
}

interface FootKeys {
  /** What goes on. */
  next?: AddKey
  /** Beside it, in the way back's place (« Retirer »). */
  other?: AddKey
}

/**
 * One screen of the journey: its title, its content, and at the foot the
 * way back beside what goes on. In the panel, ‹ is at its top.
 */
export function AddPage({
  title,
  note,
  mark,
  onBack,
  next,
  other,
  children,
  ...page
}: AddPageProps & FootKeys) {
  const inPanel = useInPanel()
  if (inPanel) {
    const keys = { next, other }
    return (
      <AddPanelPage {...{ title, note, mark, onBack, ...page, ...keys }}>
        {children}
      </AddPanelPage>
    )
  }
  const aside = other ?? (onBack && { label: 'Retour', onPress: onBack })
  return (
    <>
      {title !== '' && (
        <Rise at={0}>
          <Title title={title} note={note} mark={mark} />
        </Rise>
      )}
      <Rise at={1}>
        <View style={{ gap: 12 }}>{children}</View>
      </Rise>
      <Foot>
        {next ? (
          <KeyPair
            back={aside && <Key quiet {...pressed(aside)} />}
            on={<Key {...pressed(next)} />}
          />
        ) : (
          aside && <Key quiet {...pressed(aside)} />
        )}
      </Foot>
    </>
  )
}

/** A page of the panel, its keys docked at its foot. */
function AddPanelPage({
  title,
  note,
  mark,
  onBack,
  action,
  card,
  next,
  other,
  children,
}: AddPageProps & FootKeys) {
  const room = useDockRoom()
  const docked = next ?? other
  const foot = docked ? room + 16 : undefined
  return (
    <>
      {card ? (
        <MoneyPage foot={foot ?? 60}>{children}</MoneyPage>
      ) : (
        <PanelPage
          title={title}
          about={note}
          leading={mark}
          end={action}
          back={backTo(
            onBack &&
              (() => {
                onBack()
              }),
          )}
          foot={foot}
        >
          {children}
        </PanelPage>
      )}
      {docked && (
        <KeyboardDock>
          <KeyPair
            back={other && <Button kind="quiet" {...pressed(other)} />}
            on={next && <Button {...pressed(next)} />}
          />
        </KeyboardDock>
      )}
    </>
  )
}

/**
 * A screen that brings its own title and keys (`HoldingsList`,
 * `HoldingAmount`): only the panel's top and its foot are around it.
 */
export function OwnPage(props: AddPageProps & FootKeys) {
  return useInPanel() ? <AddPage {...props} /> : props.children
}

/** A key that is felt. */
const pressed = (key: AddKey): AddKey => ({
  ...key,
  onPress: () => {
    haptic.key()
    key.onPress()
  },
})
