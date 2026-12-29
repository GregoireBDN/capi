import {
  Button,
  cn,
  ConfirmDialog,
  SETTING_GROUP_CLASS,
  SettingSwitchRow,
  Sheet,
  SheetContent,
  useIsMobile,
} from '@capi/ui'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CopyIcon, MoonStarIcon, Trash2Icon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { toast } from '#/lib/toast'
import type { WalletKeyDto } from '#/api/types.gen'
import { keyErrorMessage, keyScanText } from './WalletKeyPanels'
import {
  cryptoKeys,
  removeWalletKey,
  updateWalletKeySyncWhileAway,
} from './queries'
import { maskPublicKey, walletKeyTypeLabel } from './sources'
import {
  EditorHeader,
  editorSide,
  FORM_SHEET_SCREEN,
  SheetScroll,
} from '#/components/sheets'
import { keyChains, keyTitle } from './wallet-key-labels'

export const sheetClass = (isMobile: boolean) =>
  isMobile ? FORM_SHEET_SCREEN : 'overflow-y-auto'

/** « Type d’adresses   Native SegWit (bc1q…) », one line of a key's screen. */
function KeyFact({
  label,
  children,
  warning = false,
}: {
  label: string
  children: ReactNode
  warning?: boolean
}) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-1.5 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          'ml-auto inline-flex items-center gap-1 text-right',
          warning && 'text-warning-foreground dark:text-warning font-medium',
        )}
      >
        {children}
      </dd>
    </div>
  )
}

/**
 * One key's screen (#294, the owner's « Un écran par clé »): the key with
 * « Copier », its address type and « Changer » (an xpub), its chains, what
 * its last scan found, « Synchro hors connexion » (#749) and « Retirer
 * la clé » (not the last one).
 */
export function WalletKeySheet({
  accountId,
  walletKey,
  removable,
  writable,
  onOpenChange,
  onChangeType,
}: {
  accountId: string
  /** The key shown; the sheet is closed without one. */
  walletKey: WalletKeyDto | undefined
  /** Not the wallet's only key. */
  removable: boolean
  writable: boolean
  onOpenChange: (open: boolean) => void
  onChangeType: (key: WalletKeyDto) => void
}) {
  const isMobile = useIsMobile()
  const queryClient = useQueryClient()
  const [removing, setRemoving] = useState(false)
  // Kept while the sheet closes, so its content does not vanish mid-slide.
  const [shown, setShown] = useState(walletKey)
  useEffect(() => {
    if (walletKey) setShown(walletKey)
  }, [walletKey])

  const remove = useMutation({
    mutationFn: (key: WalletKeyDto) => removeWalletKey(accountId, key.id),
    onSuccess: async () => {
      toast.success('Clé retirée')
      setRemoving(false)
      onOpenChange(false)
      await queryClient.invalidateQueries({
        queryKey: cryptoKeys.walletKeys(accountId),
      })
    },
    onError: (error) => toast.error(keyErrorMessage(error)),
  })

  const away = useMutation({
    mutationFn: ({ key, on }: { key: WalletKeyDto; on: boolean }) =>
      updateWalletKeySyncWhileAway(accountId, key.id, on),
    onSuccess: async (updated) => {
      setShown(updated)
      await queryClient.invalidateQueries({
        queryKey: cryptoKeys.walletKeys(accountId),
      })
    },
    onError: (error) => toast.error(keyErrorMessage(error)),
  })

  const copy = async (key: WalletKeyDto) => {
    try {
      await navigator.clipboard.writeText(key.publicKey)
      toast.success('Clé copiée')
    } catch {
      toast.error('Pas copié : sélectionnez le texte')
    }
  }

  const key = walletKey ?? shown
  const scan = key ? keyScanText(key) : null
  const type = key ? walletKeyTypeLabel(key) : null
  return (
    <>
      <Sheet open={walletKey !== undefined} onOpenChange={onOpenChange}>
        <SheetContent
          side={editorSide(isMobile)}
          className={sheetClass(isMobile)}
        >
          <EditorHeader
            title={<>{key ? keyTitle(key) : 'Clé publique'}</>}
            description={
              <>
                Clé publique : elle permet de lire les soldes, jamais de
                dépenser.
              </>
            }
            className="pb-0"
          />
          {key && (
            <SheetScroll className="space-y-4 px-4 pb-6">
              <div className="card-surface flex items-center gap-2 rounded-card py-1 pr-1 pl-3">
                <span
                  className="min-w-0 flex-1 truncate font-mono text-sm"
                  title={key.publicKey}
                >
                  {maskPublicKey(key.publicKey)}
                </span>
                <Button
                  size="sm"
                  ghost
                  variant="secondary"
                  iconStart={<CopyIcon />}
                  onClick={() => void copy(key)}
                >
                  Copier
                </Button>
              </div>
              <dl>
                {type && (
                  <KeyFact label="Type d’adresses">
                    {type}
                    {writable && key.format === 'xpub' && (
                      <Button
                        size="sm"
                        ghost
                        variant="primary"
                        aria-label="Changer le type d’adresses"
                        onClick={() => onChangeType(key)}
                      >
                        Changer
                      </Button>
                    )}
                  </KeyFact>
                )}
                <KeyFact label="Réseaux">{keyChains(key)}</KeyFact>
                {scan && (
                  <KeyFact label="Dernier scan" warning={scan.warning}>
                    {scan.text}
                  </KeyFact>
                )}
              </dl>
              {writable && (
                <div className={SETTING_GROUP_CLASS}>
                  <SettingSwitchRow
                    icon={MoonStarIcon}
                    label="Synchro hors connexion"
                    checked={
                      away.isPending
                        ? away.variables.on
                        : (shown ?? key).syncWhileAway
                    }
                    onCheckedChange={(on) => away.mutate({ key, on })}
                  />
                </div>
              )}
              {writable && removable && (
                <Button
                  className="w-full"
                  outline
                  variant="danger"
                  iconStart={<Trash2Icon />}
                  onClick={() => setRemoving(true)}
                >
                  Retirer la clé
                </Button>
              )}
            </SheetScroll>
          )}
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title="Retirer cette clé ?"
        description="Les avoirs lus avec elle ne seront plus synchronisés. Vous pourrez l’ajouter à nouveau."
        confirmLabel="Retirer"
        variant="danger"
        loading={remove.isPending}
        onConfirm={() => key && remove.mutate(key)}
      />
    </>
  )
}

/**
 * Keys and tokens are settings, not content (#294): « Clés et jetons », a
 * row of « Plus d’informations » (#447) whose screen lists one row per key
 * (what it found) and one for the tokens read, each opening its own screen.
 * Those screens and « Ajouter une clé » (a page action) stay mounted with
 * the page, so they open over it.
 */
