import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'
import { Toaster } from '@capi/ui'
import NotFound from '#/components/NotFound'
import { NavigationProgress } from '#/components/app-shell'
import {
  AppEnvironmentProvider,
  readAppEnvironment,
} from '#/lib/app-environment'
import { AuthProvider } from '#/lib/auth-context'
import {
  BROKEN_PICTURE_SCRIPT,
  THEME_INIT_SCRIPT,
  ZOD_JITLESS_SCRIPT,
} from '#/lib/inline-scripts'
import { trustedInlineScript } from '#/lib/trusted-types'
import appCss from '../../globals.css?url'
import chartsCss from '../charts/charts.css?url'

const APP_NAME = 'Capi Admin'
/** Light and dark `--background`, as Capi's (`lib/pwa/environment-head.ts`). */
const THEME_COLOR = { light: '#f4f7fc', dark: '#090c1a' }

/**
 * The admin's own site (#1682): its document, name and icon. No service
 * worker: it works with a network only.
 */
export const Route = createRootRoute({
  loader: () => ({ environment: readAppEnvironment() }),
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      {
        name: 'viewport',
        content:
          'width=device-width, initial-scale=1, viewport-fit=cover, interactive-widget=resizes-content',
      },
      { title: APP_NAME },
      { name: 'robots', content: 'noindex, nofollow' },
      { name: 'application-name', content: APP_NAME },
      { name: 'mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-capable', content: 'yes' },
      { name: 'apple-mobile-web-app-title', content: APP_NAME },
      { name: 'apple-mobile-web-app-status-bar-style', content: 'default' },
      { name: 'format-detection', content: 'telephone=no' },
    ],
    links: [
      { rel: 'manifest', href: '/manifest.json' },
      { rel: 'icon', type: 'image/svg+xml', href: '/icons/admin.svg' },
      { rel: 'apple-touch-icon', href: '/icons/apple-touch-icon.png' },
      { rel: 'stylesheet', href: appCss },
      { rel: 'stylesheet', href: chartsCss },
    ],
  }),
  shellComponent: AdminDocument,
  notFoundComponent: NotFound,
})

function AdminDocument({ children }: { children: React.ReactNode }) {
  const { environment } = Route.useLoaderData()
  return (
    <html lang="fr" suppressHydrationWarning data-environment={environment}>
      <head>
        {[THEME_INIT_SCRIPT, ZOD_JITLESS_SCRIPT, BROKEN_PICTURE_SCRIPT].map(
          (script) => (
            <script
              key={script}
              dangerouslySetInnerHTML={{ __html: trustedInlineScript(script) }}
            />
          ),
        )}
        <HeadContent />
        {(['light', 'dark'] as const).map((scheme) => (
          <meta
            key={scheme}
            name="theme-color"
            content={THEME_COLOR[scheme]}
            media={`(prefers-color-scheme: ${scheme})`}
          />
        ))}
      </head>
      <body className="flex min-h-svh flex-col font-sans antialiased [overflow-wrap:anywhere]">
        <AppEnvironmentProvider value={environment}>
          <AuthProvider>
            <NavigationProgress />
            {children}
            <Toaster />
            <Scripts />
          </AuthProvider>
        </AppEnvironmentProvider>
      </body>
    </html>
  )
}
