import { captureGuide } from '@capi/shared/capture-setup'
import type { SetupGuideKey } from '@capi/shared/capture-setup'
import { createFileRoute } from '@tanstack/react-router'
import { AutoCapturePage } from '#/components/capture'
import { checkedSearch } from '#/lib/checked-search'

interface CaptureSearch {
  /** The way whose steps open at once, as in the phone app's address. */
  pour?: SetupGuideKey
}

// Its own constant: inside the route's options the page's types are lost.
const validateSearch = checkedSearch(
  (search: Record<string, unknown>): CaptureSearch => {
    const guide =
      typeof search.pour === 'string' ? captureGuide(search.pour) : undefined
    return guide ? { pour: guide.key } : {}
  },
)

export const Route = createFileRoute('/_app/_settings/settings/capture')({
  head: () => ({ meta: [{ title: 'Saisie automatique · Capi' }] }),
  validateSearch,
  component: Capture,
})

function Capture() {
  const { pour } = Route.useSearch()
  return <AutoCapturePage first={pour} />
}
