/**
 * The gallery of the components is there in development, and in a build that
 * asks for it (screenshots, a try on the phone): never in the installed app.
 */
export const GALLERY = __DEV__ || process.env.EXPO_PUBLIC_GALLERY === '1'
