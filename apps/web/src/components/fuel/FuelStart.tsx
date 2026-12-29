import { Button } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from '#/lib/toast'
import {
  afterFuelChanged,
  contactsQuery,
  createContact,
  createFuelShare,
  owedErrorMessage,
  PeoplePicker,
} from '#/components/owed'
import { categoriesQuery } from '#/lib/queries'
import { looksLikeFuel } from '@capi/shared/fuel'
import { CategoryChoice } from './CategoriesSheet'
import type { Person } from '@capi/shared/shares'

/**
 * Before fuel is shared (#963): with whom, and which categories are the
 * fills (the fuel-like ones ticked already), then « Partager l’essence ».
 * Half each to start; the mode is chosen on the screen that follows.
 */
export function FuelStart() {
  const queryClient = useQueryClient()
  const contacts = useQuery(contactsQuery())
  const categories = useQuery(categoriesQuery)
  const [person, setPerson] = useState<Person | null>(null)
  const [chosen, setChosen] = useState<string[] | null>(null)
  useEffect(() => {
    if (chosen === null && categories.data) {
      setChosen(categories.data.filter(looksLikeFuel).map((c) => c.id))
    }
  }, [categories.data, chosen])
  const picked = chosen ?? []
  const start = useMutation({
    mutationFn: async () => {
      const contactId =
        person!.contactId ?? (await createContact({ name: person!.name })).id
      return createFuelShare({ contactId, categoryIds: picked })
    },
    onSuccess: () => afterFuelChanged(queryClient),
    onError: (error) => toast.error(owedErrorMessage(error)),
  })
  return (
    <div className="space-y-5">
      <div className="card-surface rounded-card p-3">
        <PeoplePicker
          label="Avec qui ?"
          single
          contacts={contacts.data ?? []}
          chosen={person ? [person] : []}
          onPick={setPerson}
        />
      </div>
      <div className="card-surface rounded-card p-3">
        <CategoryChoice
          chosen={picked}
          onToggle={(id) =>
            setChosen(
              picked.includes(id)
                ? picked.filter((other) => other !== id)
                : [...picked, id],
            )
          }
        />
      </div>
      <Button
        variant="primary"
        className="w-full"
        disabled={!person || picked.length === 0 || start.isPending}
        onClick={() => start.mutate()}
      >
        Partager l’essence
      </Button>
    </div>
  )
}
