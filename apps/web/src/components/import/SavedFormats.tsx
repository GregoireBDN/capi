import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Button,
  ConfirmDialog,
  IconDisc,
  ItemRow,
  Sheet,
  SheetBar,
  SheetDescription,
  useIsMobile,
} from '@capi/ui'
import { Columns3Icon, Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { toast } from '#/lib/toast'
import { importProfilesControllerRemove } from '#/api'
import type { ImportProfileDto } from '#/api'
import { FormSheetBody, HalfSheetContent } from '#/components/sheets'
import { importKeys, importProfilesQuery, unwrap } from './api'
import { genericErrorMessage } from './errors'
import { formatDateTime } from './format'

/**
 * « Formats enregistrés » and their count (#431), once a file no reader knew
 * was given its columns: opens their half panel. Nothing without one.
 */
export function SavedFormats() {
  const profiles = useQuery(importProfilesQuery)
  const isMobile = useIsMobile()
  const [open, setOpen] = useState(false)
  const list = profiles.data ?? []
  // The last one deleted closes the panel with its row.
  if (list.length === 0) return null
  return (
    <>
      <ItemRow
        variant="card"
        leading={
          <IconDisc color="var(--primary)" tone="tint" size="lg">
            <Columns3Icon />
          </IconDisc>
        }
        title="Formats enregistrés"
        amount={String(list.length)}
        onClick={() => setOpen(true)}
      />
      <Sheet open={open} onOpenChange={setOpen}>
        <HalfSheetContent isMobile={isMobile}>
          <SheetBar title="Formats enregistrés" />
          <SheetDescription className="sr-only">
            Les fichiers dont vous avez indiqué les colonnes.
          </SheetDescription>
          <FormSheetBody className="pt-1 pb-6">
            <FormatList list={list} />
          </FormSheetBody>
        </HalfSheetContent>
      </Sheet>
    </>
  )
}

/** Each is deletable: a file of that source is then asked its columns again. */
function FormatList({ list }: { list: readonly ImportProfileDto[] }) {
  const queryClient = useQueryClient()
  const [toDelete, setToDelete] = useState<ImportProfileDto | null>(null)

  const remove = useMutation({
    mutationFn: (profile: ImportProfileDto) =>
      unwrap(
        importProfilesControllerRemove({
          path: { id: profile.id },
          throwOnError: false,
        }),
      ),
    onSuccess: (_, profile) => {
      setToDelete(null)
      toast.success(`Format supprimé · ${profile.name}`)
      void queryClient.invalidateQueries({ queryKey: importKeys.profiles })
      void queryClient.invalidateQueries({ queryKey: importKeys.imports })
    },
    onError: (err) => toast.error(genericErrorMessage(err)),
  })

  return (
    <>
      <ul className="card-surface rounded-card space-y-1 py-1.5">
        {list.map((profile) => (
          <li
            key={profile.id}
            className="flex min-h-11 items-center justify-between gap-2 py-1 pr-1 pl-3"
          >
            <div className="min-w-0">
              <p className="truncate text-sm">{profile.name}</p>
              <p className="text-muted-foreground text-xs">
                {profile.lastUsedAt
                  ? `Utilisé le ${formatDateTime(profile.lastUsedAt)}`
                  : 'Jamais utilisé'}
              </p>
            </div>
            <Button
              type="button"
              size="sm"
              iconOnly
              variant="secondary"
              ghost
              aria-label={`Supprimer le format ${profile.name}`}
              onClick={() => setToDelete(profile)}
            >
              <Trash2Icon />
            </Button>
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => {
          if (!open && !remove.isPending) setToDelete(null)
        }}
        onConfirm={() => {
          if (toDelete) remove.mutate(toDelete)
        }}
        title="Supprimer ce format ?"
        description={
          toDelete
            ? `Les prochains fichiers de « ${toDelete.name} » ne seront plus reconnus : il faudra indiquer à nouveau leurs colonnes. Les imports déjà faits restent.`
            : undefined
        }
        confirmLabel="Supprimer"
        variant="danger"
        loading={remove.isPending}
      />
    </>
  )
}
