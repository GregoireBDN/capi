import { Button, Card, IconDisc } from '@capi/ui'
import { useNavigate } from '@tanstack/react-router'
import { LandmarkIcon, LinkIcon, PlusIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AccountDto, BankConnectionsDto, ImportDetailDto } from '#/api'
import { useRegisterPageAction } from '#/components/app-shell'
import { currentDay } from '@capi/shared/calendar'
import { ROUTES } from '#/lib/routes'
import { BankCard } from './BankCard'
import { BankPicker } from './BankPicker'
import { BankSheet } from './BankSheet'

/**
 * The top of Relevés once a provider is set up (#1314): « Relier ma
 * banque », then a card per connected bank. Another bank is in « ⋮ ».
 */
export function BankSection({
  banks: { available, connections },
  accounts,
  openId,
  onReads,
}: {
  banks: BankConnectionsDto
  /** The accounts a bank may feed. */
  accounts: readonly AccountDto[]
  /** The bank just connected, whose panel is open (`?bank=`). */
  openId?: string
  onReads: (reads: ImportDetailDto[]) => void
}) {
  const navigate = useNavigate()
  const [picking, setPicking] = useState(false)
  const [shownId, setShownId] = useState(openId)
  const today = currentDay()
  // Asked for but never given at the bank: nothing to show.
  const given = connections.filter(({ state }) => state !== 'pending')
  // Said once: coming back to the page does not open the panel again.
  useEffect(() => {
    if (openId) void navigate({ to: ROUTES.import, search: {}, replace: true })
  }, [openId, navigate])
  return (
    <>
      {given.map((connection) => (
        <BankCard
          key={connection.id}
          connection={connection}
          today={today}
          onOpen={() => setShownId(connection.id)}
          onReads={onReads}
        />
      ))}
      {given.length === 0 && (
        <Card className="items-center gap-4 px-4 py-6">
          <IconDisc color="var(--primary)" tone="tint" size="xl">
            <LandmarkIcon />
          </IconDisc>
          <Button size="lg" fullWidth onClick={() => setPicking(true)}>
            <LinkIcon aria-hidden />
            Relier ma banque
          </Button>
        </Card>
      )}
      {available && given.length > 0 && (
        <AnotherBank onSelect={() => setPicking(true)} />
      )}
      <BankPicker
        open={picking}
        accounts={accounts}
        onClose={() => setPicking(false)}
      />
      <BankSheet
        connection={given.find(({ id }) => id === shownId)}
        accounts={accounts}
        today={today}
        onClose={() => setShownId(undefined)}
        onReads={onReads}
      />
    </>
  )
}

function AnotherBank({ onSelect }: { onSelect: () => void }) {
  useRegisterPageAction({
    label: 'Relier une autre banque',
    icon: <PlusIcon />,
    onSelect,
  })
  return null
}
