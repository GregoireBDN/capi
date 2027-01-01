import type { ReactNode } from 'react'
import { View } from 'react-native'
import { PanelPages } from '#/ui/PanelPages'

/**
 * A category's or an envelope's form, then the page one of its lines turned
 * to, and the wheel after the colours. Sliding goes back from a page, never
 * off the form, nor off the wheel: a finger there turns it.
 */
export function FormPages<TDetail extends string>({
  step,
  onStep,
  form,
  detail,
  pages,
  wheel,
}: {
  step: number
  onStep: (step: number) => void
  form: ReactNode
  detail: TDetail
  pages: Record<TDetail, ReactNode>
  /** After the colours, where the form has some. */
  wheel?: ReactNode
}) {
  // Only while they show: a field in a page out of sight pulls the pager.
  const shown = (page: ReactNode) => (step === 0 ? <View /> : page)
  return (
    <PanelPages step={step} onStep={onStep} locked={step !== 1}>
      {[
        form,
        shown(pages[detail]),
        ...(wheel && detail === 'color' ? [shown(wheel)] : []),
      ]}
    </PanelPages>
  )
}
