import { Button, EmptyState, IconDisc, Skeleton } from '@capi/ui'
import { announcementName, announcementState } from '@capi/shared/announcements'
import type { AnnouncementState } from '@capi/shared/announcements'
import { MegaphoneIcon, PlusIcon } from 'lucide-react'
import { useState } from 'react'
import type {
  AdminAnnouncementDto,
  AdminAnnouncementsDto,
} from '#/api/types.gen'
import { LoadError } from '#/components/errors'
import { StepRows } from '../charts/StepRows'
import { peopleSteps } from '../charts/steps'
import { Page, Section } from '../pages/parts'
import { ADMIN_PAGES, ADMIN_PATHS } from '../paths'
import { AdminLink } from '../shell/AdminLink'
import { ByItself } from './ByItself'
import { KIND_ICONS } from './kind-icons'
import { MessagePanel } from './MessagePanel'
import { useMessages } from './queries'
import { aboutOf } from './state'

const GROUPS: readonly { state: AnnouncementState; name: string }[] = [
  { state: 'now', name: 'En ce moment' },
  { state: 'planned', name: 'Prévu' },
  { state: 'over', name: 'Finis' },
]

/** Messages (#1850): what is shown at the next opening of Capi, to whom. */
export function MessagesPage() {
  const { data, error, refetch } = useMessages()
  return (
    <Page page={ADMIN_PAGES.messages}>
      <Button asChild size="xl" fullWidth>
        <AdminLink to={ADMIN_PATHS.newMessage}>
          <PlusIcon />
          Nouveau message
        </AdminLink>
      </Button>
      {data ? (
        <>
          <Groups {...data} />
          <ByItself on={data.captureInvite} />
        </>
      ) : error ? (
        <LoadError error={error} onRetry={refetch} />
      ) : (
        <div role="status" aria-label="Chargement" className="space-y-3">
          <Skeleton className="h-6 w-32" />
          <Skeleton className="rounded-card h-48" />
        </div>
      )}
    </Page>
  )
}

function Groups({ announcements, today }: AdminAnnouncementsDto) {
  const [shown, setShown] = useState<AdminAnnouncementDto | null>(null)
  const [open, setOpen] = useState(false)
  if (announcements.length === 0)
    return <EmptyState icon={<MegaphoneIcon />} title="Pas encore de message" />
  return (
    <>
      {GROUPS.map(({ state, name }) => {
        const messages = announcements.filter(
          (message) => announcementState(message, today) === state,
        )
        if (messages.length === 0) return null
        const counted = state !== 'planned'
        return (
          <Section
            key={state}
            title={name}
            end={
              counted && (
                <span className="text-muted-foreground text-sm">l’ont vu</span>
              )
            }
          >
            <StepRows
              label={name}
              lines={messages.map((message) => {
                const { id, kind, seen, people } = message
                const Icon = KIND_ICONS[kind]
                const about = aboutOf(message, today)
                return {
                  key: id,
                  label: `${announcementName(message)}, ${about}${counted ? `, ${seen} sur ${people} l’ont vu` : ''}`,
                  lead: (
                    <IconDisc color="var(--primary)" shape="tile" size="lg">
                      <Icon />
                    </IconDisc>
                  ),
                  name: announcementName(message),
                  note: (
                    <span className="text-muted-foreground mt-0.5 block text-xs leading-snug">
                      {about}
                    </span>
                  ),
                  steps: counted ? peopleSteps(seen, people) : undefined,
                  figure: counted ? `${seen}/${people}` : undefined,
                  onOpen: () => {
                    setShown(message)
                    setOpen(true)
                  },
                }
              })}
            />
          </Section>
        )
      })}
      <MessagePanel
        message={shown}
        today={today}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  )
}
