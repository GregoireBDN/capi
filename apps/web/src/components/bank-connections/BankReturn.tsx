import { Button, Card, IconDisc, Spinner } from '@capi/ui'
import { useMutation } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import { UnlinkIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { ROUTES } from '#/lib/routes'
import { welcomeBank } from '#/lib/welcome-resume'
import { bankErrorMessage, finishConsent } from './queries'

/**
 * Where the bank sends the user back (#1314): saves the consent, then opens
 * the bank's panel on Relevés. Read from the address as is: the router would
 * turn a code made of digits into a number.
 */
export function BankReturn() {
  const navigate = useNavigate()
  const sent = useRef(false)
  const finish = useMutation({
    mutationFn: async (query: URLSearchParams) => {
      const state = query.get('state')
      const code = query.get('code')
      if (!state || !code) return null
      return finishConsent({ state, code })
    },
    onSuccess: (connection) => {
      if (!connection) return
      // Asked from the welcome: its accounts are shown there.
      if (welcomeBank(connection.id))
        return void navigate({ to: ROUTES.welcome, replace: true })
      void navigate({
        to: ROUTES.import,
        search: { bank: connection.id },
        replace: true,
      })
    },
  })
  const { mutate } = finish
  useEffect(() => {
    // A code is good once: never sent twice.
    if (sent.current) return
    sent.current = true
    mutate(new URLSearchParams(window.location.search))
  }, [mutate])

  const refused = finish.isSuccess && finish.data === null
  if (!refused && !finish.isError) {
    return (
      <p role="status" className="flex items-center gap-3 font-semibold">
        <Spinner className="size-6" />
        Votre banque répond…
      </p>
    )
  }
  return (
    <Card className="w-full max-w-sm items-center gap-4 px-4 py-6 text-center">
      <IconDisc tone="muted" size="xl">
        <UnlinkIcon />
      </IconDisc>
      <h1 className="font-semibold">Banque non reliée</h1>
      {finish.isError && (
        <p role="alert" className="text-muted-foreground text-sm">
          {bankErrorMessage(finish.error)}
        </p>
      )}
      <Button asChild size="lg" fullWidth>
        <Link to={ROUTES.import} replace>
          Revenir aux relevés
        </Link>
      </Button>
    </Card>
  )
}

/**
 * A consent asked from the phone app (#1502): the bank's answer goes back to
 * the app, which closes this browser sheet and saves it. The key is for a
 * browser that does not leave by itself.
 */
export function AppReturn({ url }: { url: string }) {
  useEffect(() => {
    window.location.replace(url)
  }, [url])
  return (
    <Card className="w-full max-w-sm items-center gap-4 px-4 py-6 text-center">
      <p role="status" className="flex items-center gap-3 font-semibold">
        <Spinner className="size-6" />
        Retour à Capi…
      </p>
      <Button asChild size="lg" fullWidth>
        <a href={url}>Ouvrir Capi</a>
      </Button>
    </Card>
  )
}
