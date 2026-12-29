import { createFileRoute } from '@tanstack/react-router'
import { InvitationSignUp } from '#/components/auth'
import { redirectIfAuthenticated } from '#/lib/auth-guard'
import { requestOrigin } from '#/lib/request-origin'

const TITLE = 'Ton invitation'
const DESCRIPTION = 'Capi, ton argent en clair'

/**
 * The invited friend's sign-up page (#546). The code is in the link's
 * fragment (`/inscription#code=…`), read in the browser only: the preview a
 * messaging app draws for a shared link (#1693) is therefore the same for
 * everyone, without a name.
 */
export const Route = createFileRoute('/inscription')({
  beforeLoad: () => redirectIfAuthenticated(),
  loader: () => ({ origin: requestOrigin() }),
  head: ({ loaderData }) => ({
    meta: [
      { title: 'Invitation · Capi' },
      { name: 'description', content: DESCRIPTION },
      { property: 'og:type', content: 'website' },
      { property: 'og:site_name', content: 'Capi' },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESCRIPTION },
      {
        property: 'og:image',
        content: `${loaderData?.origin ?? ''}/invitation/apercu.png`,
      },
      { property: 'og:image:width', content: '1200' },
      { property: 'og:image:height', content: '630' },
      { name: 'twitter:card', content: 'summary_large_image' },
    ],
  }),
  component: InvitationSignUp,
})
