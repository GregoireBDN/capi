import { useNavigate } from '@tanstack/react-router'
import { LandmarkIcon, LinkIcon, PlusIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AccountDto, BankConnectionsDto, ImportDetailDto } from '#/api'
import { useRegisterPageAction } from '#/components/app-shell'
import { currentDay } from '@capi/shared/calendar'
import { onlyBank } from '@capi/shared/statement-year'
import { ROUTES } from '#/lib/routes'
import { BankRow, WhiteKey } from './BankRow'
import { BankPicker } from './BankPicker'
import { BankSheet } from './BankSheet'
import { BankDisc } from './parts'

/**
 * The banks on the pale blue card of Relevés once a provider is set up
 * (#1314, #1650): « Relier », then a line per connected bank. Another bank
 * is at the page's end.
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
  const ownBank = onlyBank(accounts)
  // Said once: coming back to the page does not open the panel again.
  useEffect(() => {
    if (openId) void navigate({ to: ROUTES.import, search: {}, replace: true })
  }, [openId, navigate])
  return (
    <>
      {given.map((connection) => (
        <BankRow
          key={connection.id}
          connection={connection}
          today={today}
          onOpen={() => setShownId(connection.id)}
          onReads={onReads}
        />
      ))}
      {given.length === 0 && (
        <div className="flex items-center gap-2.5">
          <BankDisc name={ownBank ?? ''} icon={LandmarkIcon} />
          <span className="min-w-0 flex-1 truncate font-semibold">
            {ownBank ?? 'Ma banque'}
          </span>
          <WhiteKey
            icon={LinkIcon}
            label="Relier ma banque"
            onClick={() => setPicking(true)}
          >
            Relier
          </WhiteKey>
        </div>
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
