import { T } from '../ui/T'

export function SectionTitle({ children }: { children: string }) {
  return (
    <T
      size={22}
      weight={700}
      accessibilityRole="header"
      style={{ paddingHorizontal: 5, marginBottom: 2 }}
    >
      {children}
    </T>
  )
}
