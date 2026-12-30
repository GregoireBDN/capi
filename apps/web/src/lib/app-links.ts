/** Where Apple looks for the links an iPhone app may open. */
export const APP_LINKS_PATH = '/.well-known/apple-app-site-association'

/** The installed app: the Apple team, then `apps/mobile/app.config.ts`'s id. */
const APP_ID = 'C42389VSP5.cloud.gbodin.capi'

/**
 * The links of Capi's emails the installed iPhone app opens: the
 * invitation's, with its code (#1666), and the one that verifies an address,
 * which counts only from the session of its account, the app's when the
 * account was made there (#1747). Every other address stays the website's,
 * the password's link included. Public by nature, read by
 * Apple's servers and not by the phone; staging answers it too, for nothing,
 * since only production's app asks for its site.
 */
export const APP_LINKS = {
  applinks: {
    details: [
      {
        appIDs: [APP_ID],
        components: [
          { '/': '/inscription', '#': 'code=*' },
          { '/': '/verify-email', '?': { token: '?*' } },
        ],
      },
    ],
  },
}
