import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { GuidedDemo } from '#/components/guided-demo'
import { WelcomeBar } from '#/components/welcome'
import { iris } from '#/lib/iris'
import { ROUTES } from '#/lib/routes'

/** The welcome's demo (#1913) at an address of its own, to see it again. */
export const Route = createFileRoute('/_app/demo')({
  head: () => ({ meta: [{ title: 'Exemple · Capi' }] }),
  component: DemoPage,
})

function DemoPage() {
  const navigate = useNavigate()
  return (
    <GuidedDemo
      bar={<WelcomeBar />}
      onLeave={() =>
        iris(() => navigate({ to: ROUTES.welcome, replace: true }))
      }
    />
  )
}
