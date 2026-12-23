import { useLocalSearchParams } from 'expo-router'
import { ToCome } from '#/nav/ToCome'

/** Every address without a route of its own yet. */
export default function OtherPage() {
  const { page, ...search } = useLocalSearchParams<{ page: string[] }>()
  const query = new URLSearchParams(search).toString()
  return (
    <ToCome path={`/${page.join('/')}`} search={query ? `?${query}` : ''} />
  )
}
