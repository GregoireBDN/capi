import type { FilingChoice } from '@capi/shared/document-filing'
import { Button, Spinner } from '@capi/ui'
import { useNavigate } from '@tanstack/react-router'
import { FolderInputIcon, XIcon } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { AccountDto } from '#/api'
import { PageHeader, PageTile, scrollAppTo } from '#/components/app-shell'
import { PdfViewer } from '#/components/documents'
import { RunSteps } from '#/components/import'
import { SectionTitle } from '#/components/shared'
import { ROUTES } from '#/lib/routes'
import { DocumentPreview } from './DocumentPreview'
import { dropDocument, sayOf, showDocument, useFilingRun } from './filing-run'
import { PlaceRows } from './PlaceRows'
import { PlaceTiles } from './PlaceTiles'
import { isReady, useFiling } from './use-filing'
import type { Filed } from './use-filing'
import { useFinish } from './use-finish'

/**
 * « Ranger » (#1647, the app's #1640; the owner, 2026-12-29: « les documents
 * un par un, c'est pas mal, mais il faudrait un aperçu »): each document
 * added, as it is, then where it goes. What Capi recognised is chosen
 * already. Nothing is sent before « Terminer ».
 */
export function FilingPage() {
  const navigate = useNavigate()
  const filing = useFiling()
  const { documents, accounts, payslips } = filing
  const { at } = useFilingRun()
  const filed = documents.at(at)
  const { busy, finish } = useFinish(filing)
  const [viewed, setViewed] = useState(false)
  const none = filed === undefined
  // The last one removed, or the page reloaded.
  useEffect(() => {
    if (none) void navigate({ to: ROUTES.import, replace: true })
  }, [none, navigate])
  if (!filed) return null
  const last = at === documents.length - 1
  const show = (to: number) => {
    showDocument(to)
    scrollAppTo({ top: 0 })
  }
  const next = () => {
    sayOf(filed.key, filed.choice)
    if (last) finish()
    else show(at + 1)
  }
  return (
    <div className="space-y-6">
      <PageHeader
        title="Ranger"
        leading={<PageTile icon={<FolderInputIcon />} />}
      />
      <div key={filed.key} className="space-y-3.5">
        <RunSteps at={at + 1} total={documents.length} />
        <DocumentPreview filed={filed} onOpen={() => setViewed(true)} />
        <Said filed={filed} accounts={accounts} payslips={payslips} />
      </div>
      <div className="grid auto-cols-fr grid-flow-col gap-2.5">
        {at > 0 && (
          <Button
            size="lg"
            variant="secondary"
            disabled={busy}
            onClick={() => show(at - 1)}
          >
            Précédent
          </Button>
        )}
        <Button
          size="lg"
          loading={busy}
          disabled={!isReady(filed)}
          onClick={next}
        >
          {nextWord(filed, last)}
        </Button>
      </div>
      <PdfViewer
        url={filed.file}
        title={filed.file.name.replace(/\.pdf$/i, '')}
        open={viewed}
        onOpenChange={setViewed}
      />
    </div>
  )
}

function nextWord({ document }: Filed, last: boolean) {
  if (last) return 'Terminer'
  return document?.kind === 'blocked' ? 'Passer' : 'Suivant'
}

/** The tiles, then what goes with the one chosen. */
function Said({
  filed,
  accounts,
  payslips,
}: {
  filed: Filed
  accounts: readonly AccountDto[]
  payslips: boolean
}) {
  const { key, document, choice, places } = filed
  const say = (change: Partial<FilingChoice>) =>
    sayOf(key, { ...choice, ...change })
  if (!document)
    return filed.failed ? (
      <Button variant="secondary" fullWidth onClick={filed.retry}>
        Pas de réponse, réessayer
      </Button>
    ) : (
      <span role="status" className="flex justify-center p-6">
        <Spinner className="size-6" />
        <span className="sr-only">Lecture du document</span>
      </span>
    )
  if (document.kind === 'blocked')
    return (
      <Button variant="secondary" fullWidth onClick={() => dropDocument(key)}>
        <XIcon aria-hidden />
        Retirer ce document
      </Button>
    )
  return (
    <>
      {places.length > 1 && (
        <div>
          {choice.place === null && <SectionTitle title="C’est quoi ?" />}
          <PlaceTiles
            places={places}
            value={choice.place}
            onChange={(place) => say({ place })}
          />
        </div>
      )}
      <PlaceRows
        filed={filed}
        accounts={accounts}
        payslips={payslips}
        onSay={say}
      />
    </>
  )
}
