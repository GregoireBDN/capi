import { createFileRoute } from '@tanstack/react-router'
import { APP_LINKS } from '#/lib/app-links'

/** Which links open the iPhone app (#1666), as Apple wants them. */
export const Route = createFileRoute('/.well-known/apple-app-site-association')(
  { server: { handlers: { GET: () => Response.json(APP_LINKS) } } },
)
