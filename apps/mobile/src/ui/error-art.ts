import page from '../../assets/errors/page.png'
import pageDark from '../../assets/errors/page-dark.png'
import gone from '../../assets/errors/gone.png'
import goneDark from '../../assets/errors/gone-dark.png'
import offline from '../../assets/errors/offline.png'
import offlineDark from '../../assets/errors/offline-dark.png'
import server from '../../assets/errors/server.png'
import serverDark from '../../assets/errors/server-dark.png'
import unexpected from '../../assets/errors/unexpected.png'
import unexpectedDark from '../../assets/errors/unexpected-dark.png'
import forbidden from '../../assets/errors/forbidden.png'
import forbiddenDark from '../../assets/errors/forbidden-dark.png'
import limited from '../../assets/errors/limited.png'
import limitedDark from '../../assets/errors/limited-dark.png'
import link from '../../assets/errors/link.png'
import linkDark from '../../assets/errors/link-dark.png'
import type { ErrorKind } from '#/lib/error-kind'

/** The web app's scenes, drawn from its `public/errors/*.svg`. */
export const ERROR_ART: Record<ErrorKind, { light: number; dark: number }> = {
  page: { light: page, dark: pageDark },
  gone: { light: gone, dark: goneDark },
  offline: { light: offline, dark: offlineDark },
  server: { light: server, dark: serverDark },
  unexpected: { light: unexpected, dark: unexpectedDark },
  forbidden: { light: forbidden, dark: forbiddenDark },
  limited: { light: limited, dark: limitedDark },
  link: { light: link, dark: linkDark },
}
