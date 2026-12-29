import { createFileRoute } from '@tanstack/react-router'
import { useId } from 'react'
import { PageHeader } from '#/components/app-shell'
import { ThemeTiles } from '#/components/settings'
import { SectionTitle } from '#/components/shared'

export const Route = createFileRoute('/_app/_settings/settings/appearance')({
  head: () => ({ meta: [{ title: 'Apparence · Capi' }] }),
  component: AppearanceRoute,
})

/**
 * Réglages › Apparence: the theme, three pictures to tap. A computer also
 * has it in the header's account menu (`AccountMenu`).
 */
function AppearanceRoute() {
  const titleId = useId()
  return (
    <div className="@container space-y-6">
      <PageHeader title="Apparence" />
      {/* Flat on the page (direction E, #1097): the pictures are what is tapped. */}
      <section aria-labelledby={titleId}>
        <SectionTitle id={titleId} title="Thème" />
        <ThemeTiles labelledBy={titleId} />
      </section>
    </div>
  )
}
