import { ConfirmDialog } from '@capi/ui'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Trash2Icon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { PositionLineDto } from '#/api/types.gen'
import { decimalToInput } from '#/components/crypto'
import { HalfFormSheet } from '#/components/sheets'
import type { HalfSheetPage } from '#/components/sheets'
import {
  lineBody,
  lineErrors,
  normalizeIsin,
  shortName,
} from '@capi/shared/positions'
import type { LineFormErrors, LineFormValues } from '@capi/shared/positions'
import { ApiRequestError } from '#/lib/queries'
import { IsinPage, LineRecap, LineRows, matchingSecurities } from './LineSteps'
import {
  afterPositionsChanged,
  positionsQuery,
  removeLine,
  securitiesQuery,
  upsertLine,
} from './queries'

/** A line's figures as the fields write them; empty for a new one. */
function startValues(line?: PositionLineDto): LineFormValues {
  return {
    isin: line?.isin ?? '',
    name: line?.name ?? '',
    quantity: line ? decimalToInput(line.quantity) : '',
    unitCost: line?.unitCostEur ? decimalToInput(line.unitCostEur) : '',
  }
}

/** Saves the line or takes it off (sold), says it, and closes. */
function useLineWrites(
  accountId: string,
  line: PositionLineDto | undefined,
  onDone: () => void,
) {
  const queryClient = useQueryClient()
  const save = useMutation({
    mutationFn: (values: LineFormValues & { said: string }) =>
      upsertLine(accountId, normalizeIsin(values.isin), lineBody(values)),
    onSuccess: async (_saved, { said }) => {
      toast.success(`${said} ${line ? 'mise à jour' : 'ajoutée'}`)
      onDone()
      await afterPositionsChanged(queryClient)
    },
    onError: (error) =>
      toast.error(
        error instanceof ApiRequestError && error.status === 400
          ? 'Ligne refusée : vérifiez l’ISIN et la quantité.'
          : 'Impossible d’enregistrer la ligne.',
      ),
  })
  const remove = useMutation({
    mutationFn: () => removeLine(accountId, line!.isin),
    onSuccess: async () => {
      toast.success(`${shortName(line!.name)} retirée des lignes`)
      onDone()
      await afterPositionsChanged(queryClient)
    },
    onError: () => toast.error('Impossible de retirer la ligne.'),
  })
  return { save, remove }
}

/**
 * Adds or changes a line as of today (ADR 0006: today's statement, or a copy
 * of the latest one dated today), or removes it (sold). A half panel, one
 * decision a page like a crypto line (#1280): which security, by its ISIN or
 * one named before, then its figures as rows. A line being changed keeps its
 * security and opens on its figures.
 */
export function LineEditor({
  open,
  onOpenChange,
  accountId,
  line,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  accountId: string
  /** The line to change, or undefined to add one. */
  line?: PositionLineDto
}) {
  const securities = useQuery({ ...securitiesQuery, enabled: open && !line })
  const positions = useQuery({ ...positionsQuery(accountId), enabled: open })
  const [values, setValues] = useState(() => startValues(line))
  const [picking, setPicking] = useState(!line)
  const [tried, setTried] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  // A fresh form on every opening, before the panel is drawn.
  const [wasOpen, setWasOpen] = useState(open)
  if (open !== wasOpen) {
    setWasOpen(open)
    if (open) {
      setValues(startValues(line))
      setPicking(!line)
      setTried(false)
    }
  }
  const set = (change: Partial<LineFormValues>) =>
    setValues((before) => ({ ...before, ...change }))
  const close = () => {
    setConfirmOpen(false)
    onOpenChange(false)
  }
  const { save, remove } = useLineWrites(accountId, line, close)

  const isin = normalizeIsin(values.isin)
  const known =
    line ?? securities.data?.find((security) => security.isin === isin) ?? null
  const errors = lineErrors(values, known?.name ?? null)
  const shown: LineFormErrors = tried ? errors : {}
  const toFigures = () => {
    setTried(false)
    setPicking(false)
  }

  const page: HalfSheetPage | undefined = picking
    ? {
        title: 'Ajouter une ligne',
        content: (
          <IsinPage
            isin={values.isin}
            error={shown.isin}
            securities={matchingSecurities(
              securities.data ?? [],
              values.isin,
              (positions.data?.lines ?? []).map((held) => held.isin),
            )}
            onChange={(typed) => set({ isin: typed })}
            onPick={(picked) => {
              set({ isin: picked })
              toFigures()
            }}
            onNext={() => (errors.isin ? setTried(true) : toFigures())}
          />
        ),
      }
    : undefined

  return (
    <>
      <HalfFormSheet
        open={open}
        onClose={close}
        title={line ? 'Modifier la ligne' : 'Ajouter une ligne'}
        description="Ce que le compte détient aujourd’hui : la ligne compte à partir de ce jour."
        onBack={line ? undefined : () => setPicking(true)}
        loading={save.isPending}
        page={page}
        second={
          line && {
            icon: Trash2Icon,
            label: 'Retirer',
            name: 'Retirer la ligne',
            variant: 'danger',
            onClick: () => setConfirmOpen(true),
          }
        }
        onSubmit={() => {
          setTried(true)
          if (Object.keys(errors).length > 0) return
          save.mutate({
            ...values,
            said: shortName(values.name.trim() || (known?.name ?? isin)),
          })
        }}
      >
        {known ? (
          <LineRecap line={{ ...known, isin }} />
        ) : (
          <p className="text-muted-foreground px-1 text-sm">
            ISIN <span className="text-foreground font-mono">{isin}</span>
          </p>
        )}
        <LineRows
          values={values}
          shown={shown}
          named={known !== null}
          set={set}
        />
      </HalfFormSheet>
      {line && (
        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title={`Retirer ${shortName(line.name)} ?`}
          description="La ligne ne compte plus à partir d’aujourd’hui (vendue) ; les relevés passés la gardent."
          confirmLabel="Retirer"
          variant="danger"
          loading={remove.isPending}
          onConfirm={() => remove.mutate()}
        />
      )}
    </>
  )
}
