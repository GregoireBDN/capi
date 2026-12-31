import type { SendMailOptions } from 'nodemailer'
import { PHONE_CID, PHONE_PNG_BASE64 } from './invitation-image'

const SRC = `"cid:${PHONE_CID}"`

/** The invitation's iPhone, attached inline to the email that shows it. */
export function inlineAttachments(
  html: string,
): NonNullable<SendMailOptions['attachments']> {
  if (!html.includes(SRC)) return []
  return [
    {
      cid: PHONE_CID,
      content: PHONE_PNG_BASE64,
      filename: `${PHONE_CID}.png`,
      encoding: 'base64',
      contentType: 'image/png',
    },
  ]
}

/** The same HTML for a browser, which knows no `cid:`. */
export function withDataUrls(html: string): string {
  return html.replaceAll(SRC, `"data:image/png;base64,${PHONE_PNG_BASE64}"`)
}
