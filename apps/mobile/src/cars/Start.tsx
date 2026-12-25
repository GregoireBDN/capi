import { looksLikeFuel } from '@capi/shared/fuel'
import type { Person } from '@capi/shared/shares'
import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { PeoplePicker } from '#/add/PeoplePicker'
import { categoriesQuery } from '#/lib/queries'
import { createContact, everyContactQuery } from '#/owed/queries'
import { Button } from '#/ui/Button'
import { SectionTitle } from '#/ui/SectionTitle'
import { change } from './change'
import { FillChoice } from './FillChoice'
import { createFuelShare } from './queries'

/**
 * Before fuel is shared (#963): with whom, and which categories are the
 * fills (the fuel-like ones ticked already), then « Partager l’essence ».
 * Half each to start; the mode is chosen on the screen that follows.
 */
export function Start() {
  const contacts = useQuery(everyContactQuery)
  const categories = useQuery(categoriesQuery)
  const [person, setPerson] = useState<Person | null>(null)
  const [touched, setTouched] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)
  const picked =
    touched ??
    (categories.data ?? []).filter(looksLikeFuel).map((category) => category.id)
  async function start(who: Person) {
    const contactId =
      who.contactId ?? (await createContact({ name: who.name })).id
    await createFuelShare({ contactId, categoryIds: picked })
  }
  return (
    <>
      <SectionTitle>Avec qui ?</SectionTitle>
      <PeoplePicker
        label="Avec qui ?"
        contacts={contacts.data ?? []}
        chosen={person ? [person] : []}
        onPick={setPerson}
      />
      <SectionTitle>Pleins</SectionTitle>
      <FillChoice
        chosen={picked}
        onToggle={(id) =>
          setTouched(
            picked.includes(id)
              ? picked.filter((other) => other !== id)
              : [...picked, id],
          )
        }
      />
      <Button
        label="Partager l’essence"
        busy={busy}
        disabled={!person || picked.length === 0}
        onPress={() => {
          if (!person) return
          setBusy(true)
          void change(() => start(person)).finally(() => setBusy(false))
        }}
      />
    </>
  )
}
