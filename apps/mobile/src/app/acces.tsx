import { formatDay } from '@capi/shared/access-labels'
import type { AccessItem } from '@capi/shared/accesses'
import { router, useLocalSearchParams } from 'expo-router'
import { Check, Pencil, Tag, Unplug } from 'lucide-react-native'
import { useState } from 'react'
import { AccessCalls, AccessFacts } from '#/assistants/AccessFacts'
import { endAccess, renameAccessKey } from '#/assistants/queries'
import { useAccesses } from '#/assistants/use-accesses'
import { Failure } from '#/auth/AuthFrame'
import { Identity } from '#/auth/Identity'
import { useFresh } from '#/auth/use-fresh'
import { PanelPage } from '#/budget/PanelPage'
import { ask } from '#/lib/ask'
import { haptic } from '#/lib/haptics'
import { saveFailure } from '#/lib/session-fetch'
import { useTheme } from '#/lib/theme'
import { Button } from '#/ui/Button'
import { Sheet } from '#/ui/Sheet'
import { T } from '#/ui/T'
import { TextField } from '#/ui/TextField'
import { toast } from '#/ui/Toast'

const NAME_MAX = 100

/** A name to tell a key from another: « Mac du salon », « Script d’export ». */
function Rename({
  access,
  onDone,
}: {
  access: AccessItem
  onDone: () => void
}) {
  const [name, setName] = useState(access.name)
  const [failure, setFailure] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const typed = name.trim()
  async function save() {
    if (typed === '') return setFailure('Donne-lui un nom')
    if (typed === access.name) return onDone()
    setBusy(true)
    try {
      await renameAccessKey(access.id, typed)
      haptic.done()
      toast({ text: 'Accès renommé' })
      onDone()
    } catch (error) {
      haptic.refused()
      setFailure(saveFailure(error))
      setBusy(false)
    }
  }
  return (
    <PanelPage
      title="Renommer"
      back={{ label: `Retour à ${access.name}`, onPress: onDone }}
      foot={40}
    >
      <TextField
        icon={Tag}
        label="Nom"
        value={name}
        onChange={setName}
        error={failure}
        maxLength={NAME_MAX}
        autoComplete="off"
        autoFocus
        returnKeyType="done"
        onSubmitEditing={() => void save()}
      />
      <Button
        icon={Check}
        label="Enregistrer"
        busy={busy}
        onPress={() => void save()}
      />
    </PanelPage>
  )
}

/**
 * One access (`?key=`), a half panel (#329): what it may do, its last use,
 * its end, what it did in plain words, then « Renommer » (a key) and
 * « Révoquer » or « Déconnecter » (a connected app), asked first. Ending one
 * takes effect at once.
 */
export default function AccessPanel() {
  const theme = useTheme()
  const { key } = useLocalSearchParams<{ key?: string }>()
  const { accesses, now } = useAccesses()
  const [renaming, setRenaming] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const fresh = useFresh((error) => setFailure(saveFailure(error)))
  const access = accesses.find((one) => one.key === key)
  if (!access) return <Sheet>{null}</Sheet>
  const isApp = access.kind === 'app'
  const end = () =>
    ask({
      title: `${isApp ? 'Déconnecter' : 'Révoquer'} ${access.name} ?`,
      about: isApp
        ? 'L’application perd l’accès tout de suite. Pour la reconnecter, ajoute à nouveau le connecteur depuis l’assistant.'
        : 'Ce qui l’utilise perd l’accès tout de suite. C’est définitif.',
      action: isApp ? 'Déconnecter' : 'Révoquer',
      cancel: 'Annuler',
      run: () => {
        setFailure(null)
        void fresh.run(async () => {
          await endAccess(access)
          haptic.done()
          toast({
            text: isApp
              ? `Appli déconnectée · ${access.name}`
              : `Accès retiré · ${access.name}`,
          })
          router.back()
        })
      },
    })
  if (renaming)
    return (
      <Sheet>
        <Rename access={access} onDone={() => setRenaming(false)} />
      </Sheet>
    )
  return (
    <Sheet>
      <PanelPage title={access.name} foot={40}>
        {fresh.stale ? (
          <Identity
            label={isApp ? 'Déconnecter' : 'Révoquer'}
            onDone={fresh.again}
          />
        ) : (
          <>
            <T size={16.5} color={theme.muted}>
              {isApp
                ? `Connecteur ${access.host ?? ''}, connecté le ${formatDay(access.createdAt)}`
                : `Créé le ${formatDay(access.createdAt)}`}
            </T>
            <AccessFacts access={access} now={now} />
            <AccessCalls access={access} now={now} />
            {!isApp && (
              <Button
                kind="quiet"
                icon={Pencil}
                label="Renommer"
                onPress={() => {
                  haptic.open()
                  setRenaming(true)
                }}
              />
            )}
            <Button
              kind="danger"
              icon={Unplug}
              label={isApp ? 'Déconnecter' : 'Révoquer'}
              busy={fresh.busy}
              onPress={end}
            />
          </>
        )}
        <Failure>{failure}</Failure>
      </PanelPage>
    </Sheet>
  )
}
