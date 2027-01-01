import { cn } from '@capi/ui'
import { ImageIcon } from 'lucide-react'
import { useState } from 'react'
import { usePhoto } from '#/components/documents'

/**
 * A photo not sent yet (#1676), as it is, from its top; an icon until it is
 * read, and for one this browser cannot draw (an iPhone's HEIC).
 */
export function PhotoPage({
  file,
  className,
}: {
  file: File
  className?: string
}) {
  const photo = usePhoto(file)
  const [broken, setBroken] = useState(false)
  return (
    <span
      aria-hidden
      className={cn('bg-card block overflow-hidden', className)}
    >
      {photo && !broken ? (
        <img
          src={photo}
          alt=""
          className="size-full object-cover object-top"
          onError={() => setBroken(true)}
        />
      ) : (
        <span className="text-chart-7 bg-chart-7/15 grid size-full place-items-center">
          <ImageIcon className="size-[24px]" />
        </span>
      )}
    </span>
  )
}
