import { useQuery } from '@tanstack/react-query'
import { useLocalSearchParams } from 'expo-router'
import { Ban } from 'lucide-react-native'
import { useState } from 'react'
import {
  categoryPartDraft,
  categoryPartsBody,
  takenCategories,
} from '@capi/shared/usual-share'
import { MoneyCard } from '#/amount/MoneyCard'
import { MoneyPage } from '#/amount/MoneyPage'
import type {
  ContactDto,
  OwedCategoryDto,
  SharedCategoryDto,
} from '#/api/types.gen'
import { PanelNote } from '#/ui/PanelNote'
import { usePanelSave } from '#/envelopes/use-panel-save'
import { categoryIcon } from '#/lib/icons'
import { categoriesQuery } from '#/lib/queries'
import { useTheme } from '#/lib/theme'
import { categorySharesQuery, shareCategory } from '#/owed/category-shares'
import { PartFigure } from '#/owed/PartFigure'
import { everyContactQuery } from '#/owed/queries'
import { CategoryPicker } from '#/ui/CategoryPicker'
import { SaveDock } from '#/ui/KeyboardDock'
import { LoadError } from '#/ui/LoadError'
import { PanelPage } from '#/ui/PanelPage'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet, useUnsaved } from '#/ui/Sheet'
import { T } from '#/ui/T'

/**
 * A category always shared with someone (#1879), a half panel: chosen first
 * when it is added, then their part of every expense filed in it. The web's
 * `CategoryShareSheet`.
 */
export default function CategoryShare() {
  const { contactId, categoryId } = useLocalSearchParams<{
    contactId: string
    categoryId?: string
  }>()
  const contacts = useQuery(everyContactQuery)
  const shares = useQuery(categorySharesQuery)
  const contact = contacts.data?.find(({ id }) => id === contactId)
  const failed = [contacts, shares].find((query) => query.isError)
  return (
    <Sheet>
      {contact && shares.data ? (
        <Panel
          contact={contact}
          shares={shares.data}
          opened={shares.data.find(
            ({ category }) => category.id === categoryId,
          )}
        />
      ) : (
        failed && (
          <LoadError
            error={failed.error}
            busy={failed.isFetching}
            onRetry={() => void failed.refetch()}
          />
        )
      )}
    </Sheet>
  )
}

/** The category being set, and their part of it as it is tapped. */
interface Target {
  category: OwedCategoryDto
  shared: SharedCategoryDto | undefined
  part: ReturnType<typeof categoryPartDraft>
  bps: number
}

function targetOf(
  category: OwedCategoryDto,
  shared: SharedCategoryDto | undefined,
  contact: ContactDto,
): Target {
  const part = categoryPartDraft(shared, contact)
  return { category, shared, part, bps: part.start }
}

function Panel({
  contact,
  shares,
  opened,
}: {
  contact: ContactDto
  shares: readonly SharedCategoryDto[]
  /** The one tapped; none, it is chosen here. */
  opened: SharedCategoryDto | undefined
}) {
  const categories = useQuery(categoriesQuery).data ?? []
  const [target, setTarget] = useState(
    () => opened && targetOf(opened.category, opened, contact),
  )
  const [step, setStep] = useState(0)
  const letGo = useUnsaved(
    target !== undefined && target.bps !== target.part.start,
  )
  const taken = takenCategories(shares, contact.id)
  const page = (
    <MoneyPage foot={target?.part.set ? 170 : 110}>
      {target && (
        <PartCard
          contact={contact}
          target={target}
          onChange={(bps) => setTarget({ ...target, bps })}
          onBack={opened ? undefined : () => setStep(0)}
        />
      )}
    </MoneyPage>
  )
  return (
    <>
      {opened ? (
        page
      ) : (
        <PanelPages step={step} onStep={setStep} locked>
          <PanelPage title="Toujours partager">
            <CategoryPicker
              categories={categories.filter(({ id }) => !taken.includes(id))}
              kinds={['expense']}
              value={null}
              onPick={(picked) => {
                const shared = shares.find(
                  (one) => one.category.id === picked.id,
                )
                setTarget(targetOf(picked, shared, contact))
                setStep(1)
              }}
            />
          </PanelPage>
          {page}
        </PanelPages>
      )}
      {target && (opened || step === 1) && (
        <Dock contact={contact} target={target} letGo={letGo} />
      )}
    </>
  )
}

/** Their part of every expense filed in the category. */
function PartCard({
  contact,
  target: { category, part, bps },
  onChange,
  onBack,
}: {
  contact: ContactDto
  target: Target
  onChange: (bps: number) => void
  onBack: (() => void) | undefined
}) {
  const theme = useTheme()
  return (
    <MoneyCard
      badge={{
        icon: categoryIcon(category.icon),
        color: category.color ?? theme.primary,
      }}
      name={category.name}
      gesture={`Part de ${contact.name}`}
      onBack={onBack}
    >
      <PartFigure
        name={contact.name}
        bps={bps}
        others={part.others}
        max={part.max}
        onChange={onChange}
      />
      <T
        size={16}
        weight={500}
        color={theme.muted}
        style={{ textAlign: 'center', paddingTop: 10 }}
      >
        {part.words}
      </T>
    </MoneyCard>
  )
}

/** « Enregistrer », then « Ne plus partager » on one already shared. */
function Dock({
  contact,
  target: { category, shared, part, bps },
  letGo,
}: {
  contact: ContactDto
  target: Target
  letGo: () => void
}) {
  const { busy, failure, save } = usePanelSave(letGo)
  const send = (next: number | null, done: string) =>
    void save(
      () =>
        shareCategory(category.id, {
          parts: categoryPartsBody(shared, contact.id, next),
        }),
      done,
    )
  return (
    <SaveDock
      busy={busy}
      disabled={part.set && bps === part.start}
      onSave={() =>
        send(bps, `Partage enregistré · ${category.name}, avec ${contact.name}`)
      }
      deleteLabel="Ne plus partager"
      deleteIcon={Ban}
      onDelete={
        part.set
          ? () => send(null, `Partage arrêté · ${category.name}`)
          : undefined
      }
      above={<PanelNote>{failure}</PanelNote>}
    />
  )
}
