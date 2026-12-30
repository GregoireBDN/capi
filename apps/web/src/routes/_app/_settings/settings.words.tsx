import { createFileRoute } from '@tanstack/react-router'
import { PageHeader } from '#/components/app-shell'
import { WordsSettings } from '#/components/search'

export const Route = createFileRoute('/_app/_settings/settings/words')({
  head: () => ({ meta: [{ title: 'Mes mots · Capi' }] }),
  component: WordsRoute,
})

/** Réglages › Mes mots (#1712): what Capi was taught, to take back. */
function WordsRoute() {
  return (
    <div className="@container space-y-6">
      <PageHeader title="Mes mots" />
      <WordsSettings />
    </div>
  )
}
