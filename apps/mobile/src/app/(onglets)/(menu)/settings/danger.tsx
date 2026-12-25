import { Trash2 } from 'lucide-react-native'
import { PageHeader } from '#/nav/PageHeader'
import { Screen } from '#/nav/Screen'
import { DeleteSteps } from '#/settings/DeleteSteps'

/** Supprimer le compte (#786): the three steps, under Réglages › Compte. */
export default function DangerPage() {
  return (
    <Screen>
      <PageHeader
        title="Supprimer le compte"
        icon={Trash2}
        back={{ label: 'Compte', href: '/settings/account' }}
      />
      <DeleteSteps />
    </Screen>
  )
}
