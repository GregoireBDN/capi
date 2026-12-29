import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { toast } from '#/lib/toast'
import type { UserDto } from '#/api/types.gen'
import { GoogleIcon } from '#/components/auth'
import { PhotoCropSheet, PhotoDisc } from '#/components/owed'
import { ActionPill } from '#/components/shared'
import { AccountAvatar } from './AccountAvatar'
import {
  accountPhotoKey,
  askGooglePhoto,
  saveAccountPhoto,
  takeGooglePhoto,
  useAccountPhoto,
} from './account-photo'

/** What Google answered to « Photo Google »: its picture waits, or nothing. */
export type GooglePhotoOutcome = 'google' | 'erreur'

interface AccountPhotoProps {
  user: Pick<UserDto, 'id' | 'name'>
  /** This server knows Google: « Photo Google » shows. */
  google?: boolean
  /** Back from Google (the page's `photo` mark), read once. */
  outcome?: GooglePhotoOutcome
  onOutcomeRead?: () => void
}

/**
 * The account's big disc on Réglages › Compte (#1580), as a contact's
 * (#1227): a tap picks a picture and cuts its square, the ✕ badge removes
 * it. Saved at once, like the name beside it; the disc shows the new
 * picture while it is sent and goes back if the API refuses it.
 *
 * « Photo Google » (the owner's « seulement sur demande ») goes to Google
 * for the picture of the account chosen there, then cuts it like any other:
 * nothing is saved before « Valider ».
 */
export function AccountPhoto({
  user,
  google = false,
  outcome,
  onOutcomeRead,
}: AccountPhotoProps) {
  const { name } = user
  const queryClient = useQueryClient()
  const saved = useAccountPhoto()
  const [sending, setSending] = useState<string | null | undefined>(undefined)
  const shown = sending === undefined ? saved : sending
  const offered = useGooglePicture(outcome, onOutcomeRead)

  async function save(next: string | null) {
    setSending(next)
    try {
      await saveAccountPhoto(next)
      queryClient.setQueryData(accountPhotoKey(user.id), next)
      toast.success(next ? 'Photo enregistrée' : 'Photo retirée')
    } catch {
      toast.error('Photo pas enregistrée, réessayez')
    } finally {
      setSending(undefined)
    }
  }

  return (
    <div className="flex flex-col items-center gap-3">
      <PhotoDisc
        name={name}
        photo={shown}
        onChange={(next) => void save(next)}
        disc={<AccountAvatar name={name} size="xl" photo={shown} />}
      />
      {google && (
        <ActionPill
          icon={<GoogleIcon />}
          label="Photo Google"
          onClick={() => void goToGoogle()}
        />
      )}
      <PhotoCropSheet
        picture={offered.picture}
        onClose={offered.close}
        onDone={(jpeg) => {
          offered.close()
          void save(jpeg)
        }}
      />
    </div>
  )
}

async function goToGoogle() {
  try {
    window.location.assign(await askGooglePhoto())
  } catch {
    toast.error('Google ne répond pas')
  }
}

/**
 * Back from Google: its picture, fetched once from the API and decoded,
 * ready to be cut; a toast when Google gave none.
 */
function useGooglePicture(
  outcome: GooglePhotoOutcome | undefined,
  onRead: (() => void) | undefined,
) {
  const [picture, setPicture] = useState<HTMLImageElement | null>(null)
  // The mark is read once, even when React runs the effect twice.
  const read = useRef(false)
  useEffect(() => {
    if (!outcome || read.current) return
    read.current = true
    onRead?.()
    const none = () => toast.error('Google n’a pas donné de photo')
    if (outcome === 'erreur') {
      none()
      return
    }
    void takeGooglePhoto().then(setPicture).catch(none)
  }, [outcome, onRead])
  return { picture, close: () => setPicture(null) }
}
