/**
 * Every email template rendered with synthetic data (#678):
 * `pnpm --filter @capi/api email:preview` writes `email-previews/*.html`.
 * Above both domains, since notifications sends through email (#1151).
 */
import { writeEmailPreviews } from '#/email'
import { NOTICE_EMAIL_PREVIEWS } from '#/notifications'

void writeEmailPreviews(NOTICE_EMAIL_PREVIEWS)
