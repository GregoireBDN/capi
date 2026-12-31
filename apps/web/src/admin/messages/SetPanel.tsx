import { Button, SettingDisc } from '@capi/ui'
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_LENGTHS,
  ANNOUNCEMENT_MAX_DAYS,
  ANNOUNCEMENT_PAGES,
  ANNOUNCEMENT_REPEATS,
} from '@capi/shared/announcements'
import { addDays } from '@capi/shared/days'
import { keysOf } from '@capi/shared/usage'
import {
  AppWindowIcon,
  BanIcon,
  CalendarDaysIcon,
  HourglassIcon,
  KeyRoundIcon,
  MoonIcon,
  RepeatIcon,
  SmartphoneIcon,
  SunIcon,
  SunriseIcon,
  UserRoundCheckIcon,
  UsersRoundIcon,
  EyeIcon,
  FlaskConicalIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import { useState } from 'react'
import type { ReactNode } from 'react'
import type { AnnouncementPersonDto } from '#/api/types.gen'
import { ChoiceList } from '#/components/shared'
import type { Choice } from '#/components/shared'
import { FORM_SHEET_KEY } from '#/components/sheets'
import { Panel } from '../pages/parts'
import { DaysAhead } from './DaysAhead'
import { audienceOf, endOf, startOf } from './draft'
import type { Draft } from './draft'
import { PeopleToPick } from './PeopleToPick'

export type Setting = 'audience' | 'start' | 'length' | 'repeat' | 'page'

const TITLES: Record<Setting, string> = {
  audience: 'Pour qui',
  start: 'Dès',
  length: 'Pendant',
  repeat: 'Montrer',
  page: 'Bouton',
}

const AUDIENCE_ICONS: Record<keyof typeof ANNOUNCEMENT_AUDIENCES, LucideIcon> =
  {
    everyone: UsersRoundIcon,
    testers: FlaskConicalIcon,
    without_app: SmartphoneIcon,
    without_code: KeyRoundIcon,
    away: MoonIcon,
    picked: UserRoundCheckIcon,
  }

const ON_CALENDAR = 'date'
const NO_PAGE = 'none'

interface SetPanelProps {
  setting: Setting | null
  open: boolean
  draft: Draft
  people: readonly AnnouncementPersonDto[]
  today: string
  onSet: (change: Partial<Draft>) => void
  onClose: () => void
}

/**
 * One setting's choices (#1850). A choice is kept at once and closes the
 * panel; « Choisir » and « Une date » go on in the same panel, never over it.
 */
export function SetPanel(props: SetPanelProps) {
  const { setting, open, onClose } = props
  /** Whether the choice goes on, to the people or to the calendar. */
  const [further, setFurther] = useState(false)
  const close = () => {
    setFurther(false)
    onClose()
  }
  if (!setting) return null
  const Further = setting === 'audience' ? Picking : Dating
  return (
    <Panel
      open={open}
      onClose={close}
      title={TITLES[setting]}
      onBack={further ? () => setFurther(false) : undefined}
    >
      {further ? (
        <Further {...props} setting={setting} onClose={close} />
      ) : (
        <Choices
          {...props}
          setting={setting}
          onFurther={() => setFurther(true)}
          onClose={close}
        />
      )}
    </Panel>
  )
}

const disc = (icon: LucideIcon): ReactNode => <SettingDisc icon={icon} />

type StepProps = SetPanelProps & { setting: Setting }

function Choices(props: StepProps & { onFurther: () => void }) {
  const { setting, onSet, onClose, onFurther } = props
  const { choices, value, change } = OFFERS[setting](props)
  return (
    <ChoiceList
      label={TITLES[setting]}
      choices={choices}
      value={value}
      onChange={(id) => {
        const next = change(id)
        if (!next) return onFurther()
        onSet(next)
        onClose()
      }}
    />
  )
}

interface Offer {
  choices: Choice[]
  value: string | null
  /** None: the choice goes on in the panel. */
  change: (id: string) => Partial<Draft> | null
}

const OFFERS: Record<Setting, (props: StepProps) => Offer> = {
  audience: ({ draft, people }) => ({
    choices: keysOf(ANNOUNCEMENT_AUDIENCES).map((audience) => {
      const count = audienceOf({ ...draft, audience }, people).length
      const picked = audience === 'picked'
      return {
        id: audience,
        icon: disc(AUDIENCE_ICONS[audience]),
        label: ANNOUNCEMENT_AUDIENCES[audience],
        value: picked && count === 0 ? undefined : count,
        disabled: !picked && count === 0,
      }
    }),
    value: draft.audience,
    change: (id) =>
      id === 'picked' ? null : { audience: id as Draft['audience'] },
  }),
  start: ({ draft, today }) => {
    const tomorrow = addDays(today, 1)
    const start = startOf(draft, today)
    return {
      choices: [
        { id: today, icon: disc(SunIcon), label: 'Maintenant' },
        { id: tomorrow, icon: disc(SunriseIcon), label: 'Demain' },
        { id: ON_CALENDAR, icon: disc(CalendarDaysIcon), label: 'Une date' },
      ],
      value: start > tomorrow ? ON_CALENDAR : start,
      change: (id) =>
        id === ON_CALENDAR ? null : { startsOn: id === today ? null : id },
    }
  },
  length: ({ draft }) => ({
    choices: [
      ...ANNOUNCEMENT_LENGTHS.map(({ days, name }) => ({
        id: String(days),
        icon: disc(HourglassIcon),
        label: name,
      })),
      {
        id: ON_CALENDAR,
        icon: disc(CalendarDaysIcon),
        label: 'Jusqu’à une date',
      },
    ],
    value:
      typeof draft.length === 'number' ? String(draft.length) : ON_CALENDAR,
    change: (id) => (id === ON_CALENDAR ? null : { length: Number(id) }),
  }),
  repeat: ({ draft }) => ({
    choices: [
      {
        id: 'once',
        icon: disc(EyeIcon),
        label: ANNOUNCEMENT_REPEATS.once,
        note: undefined,
      },
      {
        id: 'daily',
        icon: disc(RepeatIcon),
        label: ANNOUNCEMENT_REPEATS.daily,
        note: 'Jusqu’à ce que ce soit fait',
      },
    ],
    value: draft.repeat,
    change: (id) => ({ repeat: id as Draft['repeat'] }),
  }),
  page: ({ draft }) => ({
    choices: [
      { id: NO_PAGE, icon: disc(BanIcon), label: 'Aucun' },
      ...keysOf(ANNOUNCEMENT_PAGES).map((page) => ({
        id: page,
        icon: disc(AppWindowIcon),
        label: ANNOUNCEMENT_PAGES[page].action,
      })),
    ],
    value: draft.page ?? NO_PAGE,
    change: (id) => ({ page: id === NO_PAGE ? null : (id as Draft['page']) }),
  }),
}

/** The people, ticked one by one. */
function Picking({ draft, people, onSet, onClose }: StepProps) {
  const [picked, setPicked] = useState(draft.picked)
  return (
    <>
      <PeopleToPick
        kind={draft.kind}
        people={people}
        picked={picked}
        onPick={setPicked}
      />
      <Button
        className={FORM_SHEET_KEY}
        disabled={picked.length === 0}
        onClick={() => {
          onSet({ audience: 'picked', picked })
          onClose()
        }}
      >
        C’est bon
      </Button>
    </>
  )
}

/** The first day, or the last one, on a calendar. */
function Dating({ setting, draft, today, onSet, onClose }: StepProps) {
  const first = setting === 'start'
  const start = startOf(draft, today)
  return (
    <DaysAhead
      value={first ? start : endOf(draft, today)}
      from={first ? today : start}
      to={addDays(first ? today : start, ANNOUNCEMENT_MAX_DAYS - 1)}
      onPick={(day) => {
        onSet(
          first ? { startsOn: day === today ? null : day } : { length: day },
        )
        onClose()
      }}
    />
  )
}
