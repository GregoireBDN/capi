import { lineReady } from '@capi/shared/statement-line'
import { useQuery } from '@tanstack/react-query'
import { Redirect, router } from 'expo-router'
import { useState } from 'react'
import { Keyboard } from 'react-native'
import { haptic } from '#/lib/haptics'
import { accountsQuery, categoriesQuery } from '#/lib/queries'
import { newLineAsked } from '#/statements/ask-new-line'
import type { LineSaid, NewLineAsked } from '#/statements/ask-new-line'
import { LineDetailPage, LineMainPage } from '#/statements/NewLinePages'
import type { LinePage } from '#/statements/NewLinePages'
import { SaveDock } from '#/ui/KeyboardDock'
import { PanelPages } from '#/ui/PanelPages'
import { Sheet } from '#/ui/Sheet'

/**
 * A new line of a statement, said in full before it is added (#1833, « Capi
 * propose, tu réponds »), the web's own panel: its category, then what else
 * it is, each on the operation editor's own page. Nothing is written: « C'est
 * bon » keeps it for « Ajouter ».
 */
export default function NewLine() {
  const [asked] = useState(newLineAsked)
  // Nobody asked: a link opened it.
  if (!asked) return <Redirect href="/connexion" />
  return <NewLineForm asked={asked} />
}

function NewLineForm({ asked }: { asked: NewLineAsked }) {
  const [said, setSaid] = useState<LineSaid>({
    edit: asked.edit,
    categoryId: asked.categoryId,
  })
  const [page, setPage] = useState<LinePage>('category')
  const [step, setStep] = useState(0)
  const pages = {
    asked,
    said,
    categories: useQuery(categoriesQuery).data ?? [],
    accounts: useQuery(accountsQuery).data ?? [],
    onChange: setSaid,
  }
  return (
    <Sheet>
      <PanelPages step={step} onStep={setStep} locked={step === 0}>
        <LineMainPage
          {...pages}
          onOpen={(next) => {
            setPage(next)
            setStep(1)
          }}
        />
        <LineDetailPage
          // Each opening starts from what the line says now.
          key={`${page}-${step}`}
          {...pages}
          page={page}
          onBack={() => {
            Keyboard.dismiss()
            setStep(0)
          }}
        />
      </PanelPages>
      {step === 0 && (
        <SaveDock
          label="C’est bon"
          disabled={!lineReady(said.edit, asked.row.amountCents)}
          onSave={() => {
            haptic.done()
            router.back()
            asked.onSaid(said)
          }}
        />
      )}
    </Sheet>
  )
}
