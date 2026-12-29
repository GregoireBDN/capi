import { Button } from '@capi/ui'
import { CopyIcon, LinkIcon, ShareIcon } from 'lucide-react'
import { writeClipboard } from '#/lib/clipboard'
import { toast } from '#/lib/toast'

/**
 * A friend's own link (#1693), the owner's « exactement ça qu'il faut » of
 * 2026-12-29: sent by any message from the phone's share sheet, or copied.
 * Capi keeps no copy of it, so it is seen here once.
 */
export function InvitationLink({ name, link }: { name: string; link: string }) {
  const canShare = 'share' in navigator

  async function share() {
    try {
      await navigator.share({
        text: `${name}, j’aimerais ton avis sur mon app.`,
        url: link,
      })
    } catch (error) {
      // The share sheet closed without a choice is not an error.
      if (error instanceof DOMException && error.name === 'AbortError') return
      toast.error('Pas partagé : copiez le lien')
    }
  }

  async function copy() {
    try {
      await writeClipboard(link)
      toast.success('Lien copié')
    } catch {
      toast.error('Pas copié, réessayez')
    }
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div
        role="status"
        className="bg-primary/10 rounded-card mb-1.5 flex items-center gap-3 p-3.5"
      >
        <span
          aria-hidden
          className="bg-primary text-primary-foreground grid size-10 shrink-0 place-items-center rounded-full [&_svg]:size-5"
        >
          <LinkIcon />
        </span>
        <p className="min-w-0">
          <span className="line-clamp-2 font-semibold">Le lien de {name}</span>
          <span className="text-muted-foreground block text-sm">
            Un seul compte, 7 jours
          </span>
        </p>
      </div>
      {canShare && (
        <Button
          type="button"
          size="lg"
          fullWidth
          iconStart={<ShareIcon />}
          onClick={() => void share()}
        >
          Partager le lien
        </Button>
      )}
      <Button
        type="button"
        size="lg"
        fullWidth
        variant={canShare ? 'secondary' : 'primary'}
        iconStart={<CopyIcon />}
        onClick={() => void copy()}
      >
        {canShare ? 'Copier' : 'Copier le lien'}
      </Button>
    </div>
  )
}
