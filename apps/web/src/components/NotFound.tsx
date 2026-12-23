import { ErrorScreen, HomeLink } from '#/components/errors'

/** An address that leads nowhere: `/` then goes home, or to the sign-in. */
export default function NotFound() {
  return <ErrorScreen kind="page" heading="h1" action={<HomeLink />} />
}
