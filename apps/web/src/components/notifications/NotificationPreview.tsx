/**
 * What the notification looks like on the phone (#722, laid out as iOS
 * draws it, the owner's ask on #723): a rounded frosted card, the app icon
 * on the left, the notification's name in bold with « maintenant » on its
 * right, its text below on up to three lines. No hour, no date. The API
 * sends the same: the name as the title, the text as the body.
 */
export function NotificationPreview({
  title,
  body,
}: {
  title: string
  body: string
}) {
  return (
    <div
      role="img"
      aria-label={`Aperçu : ${title}. ${body}`}
      className="flex items-center gap-3 rounded-[24px] bg-neutral-500/15 px-3.5 py-3 shadow-sm ring-1 ring-white/40 backdrop-blur-xl dark:bg-white/10 dark:ring-white/10"
    >
      <img
        src="/icons/icon-192.png"
        alt=""
        className="size-[38px] shrink-0 rounded-[9px] shadow-sm"
      />
      <div className="min-w-0 flex-1 text-[15px] leading-[1.3]">
        <div className="flex items-baseline gap-2">
          <p className="min-w-0 flex-1 truncate font-semibold">{title}</p>
          <span className="text-muted-foreground shrink-0 text-[13px]">
            maintenant
          </span>
        </div>
        <p className="line-clamp-3 text-pretty">{body}</p>
      </div>
    </div>
  )
}
