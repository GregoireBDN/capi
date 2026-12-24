import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { ScrollView, useWindowDimensions, View } from 'react-native'
import type { ScrollViewInstance } from 'react-native'

/**
 * The steps of a panel side by side, slid by a finger or by its dock. The
 * panel keeps its height: only the pages move. A panel never opens another
 * one over itself, it turns a page.
 */
export function PanelPages({
  step,
  onStep,
  locked = false,
  children,
}: {
  step: number
  /** A finger slid to another page. */
  onStep: (step: number) => void
  /** Something is missing: no sliding on. */
  locked?: boolean
  children: ReactNode[]
}) {
  const { width } = useWindowDimensions()
  const pager = useRef<ScrollViewInstance>(null)
  /** The page the pager rests on, or is on its way to. */
  const at = useRef(step)
  // A panel can open on another page than its first.
  const first = useRef(step)
  useEffect(() => {
    if (first.current > 0)
      pager.current?.scrollTo({ x: first.current * width, animated: false })
    // Only as it opens.
  }, [])
  useEffect(() => {
    if (at.current === step) return
    at.current = step
    pager.current?.scrollTo({ x: step * width, animated: true })
  }, [step, width])
  return (
    <ScrollView
      ref={pager}
      horizontal
      pagingEnabled
      contentOffset={{ x: first.current * width, y: 0 }}
      scrollEnabled={!locked}
      bounces={false}
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="always"
      onMomentumScrollEnd={(event) => {
        const page = Math.round(event.nativeEvent.contentOffset.x / width)
        if (page === at.current) return
        at.current = page
        onStep(page)
      }}
    >
      {children.map((page, index) => (
        <View
          key={index}
          accessibilityElementsHidden={index !== step}
          importantForAccessibility={
            index === step ? 'auto' : 'no-hide-descendants'
          }
          style={{ width }}
        >
          {page}
        </View>
      ))}
    </ScrollView>
  )
}
