import type { AnnouncementPersonDto } from '#/api/types.gen'
import type { Face } from '../charts/bead'

/** Someone with an account, in the one blue of every face. */
export const asPerson = ({ id, name }: AnnouncementPersonDto): Face => ({
  id,
  name,
  step: 1,
})
