import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { toast } from 'sonner'
import type { UserDto } from '#/api/types.gen'
import { PhotoDisc } from '#/components/owed'
import { AccountAvatar } from './AccountAvatar'
import {
  accountPhotoKey,
  saveAccountPhoto,
  useAccountPhoto,
} from './account-photo'

/**
 * The account's big disc on Réglages › Compte (#1580), as a contact's
 * (#1227): a tap picks a picture and cuts its square, the ✕ badge removes
 * it. Saved at once, like the name beside it; the disc shows the new
 * picture while it is sent and goes back if the API refuses it.
 */
export function AccountPhoto({ user }: { user: Pick<UserDto, 'id' | 'name'> }) {
  const { name } = user
  const queryClient = useQueryClient()
  const saved = useAccountPhoto()
  const [sending, setSending] = useState<string | null | undefined>(undefined)
  const shown = sending === undefined ? saved : sending

  async function save(next: string | null) {
    setSending(next)
    try {
      await saveAccountPhoto(next)
      queryClient.setQueryData(accountPhotoKey(user.id), next)
      toast.success(next ? 'Photo enregistrée' : 'Photo retirée')
    } catch {
      toast.error('Impossible d’enregistrer la photo')
    } finally {
      setSending(undefined)
    }
  }

  return (
    <PhotoDisc
      name={name}
      photo={shown}
      onChange={(next) => void save(next)}
      disc={<AccountAvatar name={name} size="xl" photo={shown} />}
    />
  )
}
