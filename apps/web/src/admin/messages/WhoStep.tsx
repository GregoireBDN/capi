import { SettingDisc } from '@capi/ui'
import { ANNOUNCEMENT_AUDIENCES } from '@capi/shared/announcements'
import type { AnnouncementAudience } from '@capi/shared/announcements'
import { keysOf } from '@capi/shared/usage'
import {
  FlaskConicalIcon,
  KeyRoundIcon,
  MoonIcon,
  SmartphoneIcon,
  UserRoundCheckIcon,
  UsersRoundIcon,
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import type { AnnouncementPersonDto } from '#/api/types.gen'
import { ChoiceList } from '#/components/shared'
import { persons } from '../pages/persons'
import { audienceOf } from './draft'
import type { Draft } from './draft'
import { PeopleToPick } from './PeopleToPick'

const ICONS: Record<AnnouncementAudience, LucideIcon> = {
  everyone: UsersRoundIcon,
  testers: FlaskConicalIcon,
  without_app: SmartphoneIcon,
  without_code: KeyRoundIcon,
  away: MoonIcon,
  picked: UserRoundCheckIcon,
}

/** « À qui ? »: groups with how many each holds, or people one by one. */
export function WhoStep({
  draft,
  people,
  onSet,
}: {
  draft: Draft
  people: readonly AnnouncementPersonDto[]
  onSet: (change: Partial<Draft>) => void
}) {
  return (
    <div className="space-y-3">
      <ChoiceList
        label="À qui"
        choices={keysOf(ANNOUNCEMENT_AUDIENCES).map((audience) => {
          const count = audienceOf({ ...draft, audience }, people).length
          const picked = audience === 'picked'
          return {
            id: audience,
            icon: <SettingDisc icon={ICONS[audience]} />,
            label: ANNOUNCEMENT_AUDIENCES[audience],
            note: picked && count === 0 ? 'Un par un' : persons(count),
            disabled: !picked && count === 0,
          }
        })}
        value={draft.audience}
        onChange={(id) => onSet({ audience: id as AnnouncementAudience })}
      />
      {draft.audience === 'picked' && (
        <PeopleToPick
          kind={draft.kind}
          people={people}
          picked={draft.picked}
          onPick={(picked) => onSet({ picked })}
        />
      )}
    </div>
  )
}
