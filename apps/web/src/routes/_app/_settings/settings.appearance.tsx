import { createFileRoute } from '@tanstack/react-router'
import { useId } from 'react'
import { PageHeader } from '#/components/app-shell/PageHeader'
import { ThemeTiles } from '#/components/settings/ThemeTiles'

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
      <section
        aria-labelledby={titleId}
        className="glass-card rounded-card space-y-3 p-3"
      >
        <h2 id={titleId} className="text-muted-foreground text-sm font-medium">
          Thème
        </h2>
        <ThemeTiles labelledBy={titleId} />
      </section>
    </div>
  )
}
