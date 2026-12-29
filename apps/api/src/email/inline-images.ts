import type { SendMailOptions } from 'nodemailer'
import {
  NAME_CID,
  NAME_PNG_BASE64,
  PHONE_CID,
  PHONE_PNG_BASE64,
} from './invitation-image'
import { LOGO_CID, LOGO_PNG_BASE64 } from './logo'

/** Every picture an email may show: a PNG that travels with it (#677). */
const INLINE_IMAGES = [
  { cid: LOGO_CID, filename: 'capi.png', content: LOGO_PNG_BASE64 },
  { cid: NAME_CID, filename: 'capi-nom.png', content: NAME_PNG_BASE64 },
  { cid: PHONE_CID, filename: 'capi-app.png', content: PHONE_PNG_BASE64 },
]

const imagesIn = (html: string) =>
  INLINE_IMAGES.filter(({ cid }) => html.includes(`"cid:${cid}"`))

/** The pictures this email shows, attached inline, and no other. */
export function inlineAttachments(
  html: string,
): NonNullable<SendMailOptions['attachments']> {
  return imagesIn(html).map((image) => ({
    ...image,
    encoding: 'base64',
    contentType: 'image/png',
  }))
}

/** The same HTML for a browser, which knows no `cid:`. */
export function withDataUrls(html: string): string {
  return imagesIn(html).reduce(
    (page, { cid, content }) =>
      page.replaceAll(`"cid:${cid}"`, `"data:image/png;base64,${content}"`),
    html,
  )
}
