import { Button, Skeleton } from '@capi/ui'
import { allMinutes, NEEDS, needOf } from '@capi/shared/usage-reading'
import type { Need, Tester } from '@capi/shared/usage-reading'
import { useQuery } from '@tanstack/react-query'
import { UserPlusIcon } from 'lucide-react'
import { useState } from 'react'
import type { AdminUserDto } from '#/api/types.gen'
import {
  adminUsersQuery,
  InviteSheet,
  UserRow,
  UserSheet,
} from '#/components/admin-users'
import { LoadError } from '#/components/errors'
import { useFigures } from '../figures'
import { ADMIN_PAGES } from '../paths'
import { Avatar } from '../charts/bead'
import { StepRows } from '../charts/StepRows'
import { Page, Quiet, Section } from './parts'
import { aboutTester, TesterDetail } from './TesterDetail'
import { testerLine } from './tester-line'

const NEED_ORDER = Object.keys(NEEDS) as Need[]

interface OpenProps {
  /** Whose panel is open. */
  openId: string | null
  onOpen: (id: string | null) => void
}

/**
 * Testeurs (#1682, #1683): the testers by what to do for them, the other
 * accounts under them, and one panel to help, suspend or stop counting.
 */
export function TestersPage(props: OpenProps) {
  const [inviting, setInviting] = useState(false)
  return (
    <Page page={ADMIN_PAGES.testers}>
      <Button
        size="lg"
        fullWidth
        iconStart={<UserPlusIcon />}
        onClick={() => setInviting(true)}
      >
        Inviter
      </Button>
      <People {...props} />
      <InviteSheet open={inviting} onOpenChange={setInviting} />
    </Page>
  )
}

function People({ openId, onOpen }: OpenProps) {
  const users = useQuery(adminUsersQuery)
  const usage = useFigures()
  const now = new Date()

  const error = users.error ?? usage.error
  if (error)
    return (
      <LoadError
        error={error}
        onRetry={() => Promise.all([users.refetch(), usage.refetch()])}
      />
    )
  if (!users.data || !usage.data) return <Loading />

  const { testers, today } = usage.data
  const others = users.data.filter(
    (user) => !user.you && !testers.some((t) => t.id === user.id),
  )
  const opened = users.data.find((user) => user.id === openId) ?? null
  const tester = testers.find((t) => t.id === openId)
  const most = Math.max(...testers.map(allMinutes), 1)
  return (
    <>
      {NEED_ORDER.map((need) => (
        <NeedSection
          key={need}
          need={need}
          people={testers.filter((t) => needOf(t, today) === need)}
          today={today}
          most={most}
          onOpen={onOpen}
        />
      ))}
      <Others users={others} now={now} onOpen={onOpen} />
      <Quiet>Le temps depuis leur arrivée. Jamais l’argent.</Quiet>
      <UserSheet
        user={opened}
        now={now}
        about={tester && aboutTester(tester, today, opened?.state)}
        light
        avatar={tester && <Avatar tester={tester} size="lg" />}
        onClose={() => onOpen(null)}
      >
        {tester && tester.step > 0 && (
          <TesterDetail tester={tester} today={today} />
        )}
      </UserSheet>
    </>
  )
}

function Loading() {
  return (
    <div role="status" aria-label="Chargement" className="space-y-3">
      <Skeleton className="h-6 w-32" />
      <Skeleton className="rounded-card h-48" />
    </div>
  )
}

const Count = ({ n }: { n: number }) => (
  <span className="text-muted-foreground text-sm tabular-nums">{n}</span>
)

function NeedSection({
  need,
  people,
  today,
  most,
  onOpen,
}: {
  need: Need
  people: readonly Tester[]
  today: string
  /** The longest time, a full bar. */
  most: number
  onOpen: (id: string) => void
}) {
  if (people.length === 0) return null
  return (
    <Section title={NEEDS[need]} end={<Count n={people.length} />}>
      <StepRows
        label={NEEDS[need]}
        lines={people.map((t) =>
          testerLine(t, { need, today, most, onOpen: () => onOpen(t.id) }),
        )}
      />
    </Section>
  )
}

/** The accounts he did not pick as testers: nothing of them is counted. */
function Others({
  users,
  now,
  onOpen,
}: {
  users: readonly AdminUserDto[]
  now: Date
  onOpen: (id: string) => void
}) {
  if (users.length === 0) return null
  return (
    <Section title="Pas testeurs" end={<Count n={users.length} />}>
      <ul aria-label="Pas testeurs" className="card-surface rounded-card p-1">
        {users.map((user) => (
          <UserRow
            key={user.id}
            user={user}
            now={now}
            onOpen={() => onOpen(user.id)}
          />
        ))}
      </ul>
    </Section>
  )
}
