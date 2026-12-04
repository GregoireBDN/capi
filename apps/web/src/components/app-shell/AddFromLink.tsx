import { useNavigate, useRouterState } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import { ManualTransactionSheet } from '#/components/expenses/ManualTransactionSheet'

/** The search parameter that opens « Ajouter une dépense » on any page. */
export const ADD_PARAM = 'add'

/**
 * Opens « Ajouter une dépense » when the address says `?add=expense`, on
 * any signed-in page: the tap on « Noter ma journée » (#723) lands on
 * `/dashboard?add=expense`. The parameter is then taken out of the
 * address, so going back or reloading never opens it again.
 */
export function AddFromLink() {
  const navigate = useNavigate()
  const href = useRouterState({ select: (s) => s.location.href })
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const url = new URL(href, 'http://capi.local')
    if (url.searchParams.get(ADD_PARAM) !== 'expense') return
    setOpen(true)
    url.searchParams.delete(ADD_PARAM)
    void navigate({
      href: `${url.pathname}${url.search}${url.hash}`,
      replace: true,
    })
  }, [href, navigate])

  return (
    <ManualTransactionSheet
      open={open}
      onOpenChange={setOpen}
      initialKind="expense"
    />
  )
}
