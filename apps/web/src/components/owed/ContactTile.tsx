import { initialsOf } from '@capi/shared/people'
import { PageTile } from '#/components/app-shell'
import { useContactPhoto } from './ContactAvatar'

/**
 * A person before their page's title: their photo, or their initials on the
 * one blue of every badge. It is the way back, with the small « ‹ » badge
 * (`PageTile` `back`, the owner, 2026-12-19).
 */
export function ContactTile({ name }: { name: string }) {
  const photo = useContactPhoto(name)
  return (
    <PageTile
      icon={
        photo ? (
          <img
            src={photo}
            alt=""
            className="absolute inset-0 size-full rounded-[inherit] object-cover"
          />
        ) : (
          <span className="text-lg font-bold">{initialsOf(name)}</span>
        )
      }
      color="var(--primary)"
      back
    />
  )
}
