import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { SearchX } from 'lucide-react-native'
import { useState } from 'react'
import { View } from 'react-native'
import type {
  ContactOwedDto,
  ExpenseGuessDto,
  PendingClaimDto,
  ReceivableDto,
} from '#/api/types.gen'
import { contactOwedQuery, disputePendingClaim } from '#/owed/queries'
import { useAct } from '#/settle/act'
import { ClaimExpensesPage, ClaimPage } from '#/settle/ClaimPages'
import type { ClaimScreen } from '#/settle/ClaimPages'
import {
  disputeItem,
  DisputePage,
  ForgivePage,
  OtherwisePage,
  TransferPage,
} from '#/settle/ItemForms'
import { ItemPage } from '#/settle/ItemPage'
import type { ItemScreen } from '#/settle/ItemPage'
import { EmptyState } from '#/ui/EmptyState'
import { LoadError } from '#/ui/LoadError'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'

const itemOf = (data: ContactOwedDto, id: string) =>
  [
    ...data.owedToMe.open,
    ...data.owedToMe.history,
    ...data.iOwe.open,
    ...data.iOwe.history,
  ].find((item) => item.id === id)

/**
 * One line of « Les comptes », a half panel: a shared expense (`id`), or
 * what a linked person noted and is not on an expense yet (`claim`). Its
 * forms are pages of the same panel, never a second one.
 */
export default function Part() {
  const { contactId, id, claim } = useLocalSearchParams<{
    contactId: string
    id?: string
    claim?: string
  }>()
  const read = useQuery(contactOwedQuery(contactId))
  const data = read.data
  const found = data
    ? {
        name: data.contact.name,
        item: id ? itemOf(data, id) : undefined,
        note: data.pendingClaims.find((one) => one.claimId === claim),
      }
    : null
  const there = Boolean(found?.item ?? found?.note)
  // A change closes the panel and the page reads again: a note put on an
  // expense is gone by then, and stays shown on the way down.
  const [kept, setKept] = useState(found)
  if (there && found !== kept) setKept(found)
  const shown = there ? found : kept
  if (shown?.item) return <Item item={shown.item} />
  if (shown?.note) return <Claim claim={shown.note} contactName={shown.name} />
  return (
    <Sheet>
      {read.isError ? (
        <LoadError
          error={read.error}
          busy={read.isFetching}
          onRetry={() => void read.refetch()}
        />
      ) : (
        data && (
          <View style={{ padding: 18, paddingTop: 40 }}>
            <EmptyState icon={SearchX} title="Ligne introuvable" />
          </View>
        )
      )}
    </Sheet>
  )
}

function Item({ item }: { item: ReceivableDto }) {
  const act = useAct()
  const [screen, setScreen] = useState<ItemScreen>('transfer')
  const [step, setStep] = useState(0)
  const back = () => setStep(0)
  const page = { item, act, onBack: back }
  return (
    <Sheet>
      <PanelPages step={step} onStep={setStep} locked>
        <ItemPage
          item={item}
          act={act}
          onOpen={(next) => {
            setScreen(next)
            setStep(1)
          }}
        />
        {screen === 'transfer' ? (
          <TransferPage {...page} />
        ) : screen === 'otherwise' ? (
          <OtherwisePage {...page} />
        ) : screen === 'forgive' ? (
          <ForgivePage {...page} />
        ) : (
          <DisputePage
            otherName={item.shared?.otherName ?? item.contactName}
            was={item.shared?.disputeNote ?? null}
            act={act}
            onBack={back}
            onSend={disputeItem(item)}
          />
        )}
      </PanelPages>
    </Sheet>
  )
}

function Claim({
  claim,
  contactName,
}: {
  claim: PendingClaimDto
  contactName: string
}) {
  const act = useAct()
  const [picked, setPicked] = useState<ExpenseGuessDto | null>(claim.guess)
  const [screen, setScreen] = useState<ClaimScreen>('others')
  const [step, setStep] = useState(0)
  const back = () => setStep(0)
  return (
    <Sheet>
      <PanelPages step={step} onStep={setStep} locked>
        <ClaimPage
          claim={claim}
          contactName={contactName}
          picked={picked}
          act={act}
          onOpen={(next) => {
            setScreen(next)
            setStep(1)
          }}
        />
        {screen === 'others' ? (
          <ClaimExpensesPage
            claimId={claim.claimId}
            picked={picked}
            onPick={(expense) => {
              setPicked(expense)
              back()
            }}
            onBack={back}
          />
        ) : (
          <DisputePage
            otherName={claim.otherName}
            was={claim.disputeNote}
            act={act}
            onBack={back}
            onSend={(text) => disputePendingClaim(claim.claimId, text)}
          />
        )}
      </PanelPages>
    </Sheet>
  )
}
