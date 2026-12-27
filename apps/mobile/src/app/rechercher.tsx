import { SearchPanel } from '#/search/SearchPanel'
import { Sheet } from '#/ui/Sheet'

/** The search that finds anything (#1570), a half panel over any page. */
export default function Rechercher() {
  return (
    <Sheet>
      <SearchPanel />
    </Sheet>
  )
}
