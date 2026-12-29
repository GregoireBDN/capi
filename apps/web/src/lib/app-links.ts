/** Where Apple looks for the links an iPhone app may open. */
export const APP_LINKS_PATH = '/.well-known/apple-app-site-association'

/** The installed app: the Apple team, then `apps/mobile/app.config.ts`'s id. */
const APP_ID = 'C42389VSP5.cloud.gbodin.capi'

/**
 * The only link of Capi's emails the installed iPhone app opens (#1666): the
 * invitation's, with its code. Every other address stays the website's, the
 * password's and the email's links included. Public by nature, read by
 * Apple's servers and not by the phone; staging answers it too, for nothing,
 * since only production's app asks for its site.
 */
export const APP_LINKS = {
  applinks: {
    details: [
      {
        appIDs: [APP_ID],
        components: [{ '/': '/inscription', '#': 'code=*' }],
      },
    ],
  },
}
