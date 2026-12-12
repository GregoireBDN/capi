/** One item a transfer repays, chosen in « On me rembourse » / « Je rembourse ». */
export interface RepaymentLinkItem {
  receivableId: string
  amountCents: number
  /** Who owes it, and what, to say it before saving. */
  contactName: string
  label: string
}

/** What the repayment screen changes: links to drop, items to link. */
export interface RepaymentDraft {
  /** Repayments linked now (`repayments[].id`) to unlink. */
  unlink: string[]
  /** Items to link, with the part of a split transfer they go on. */
  link: { splitId?: string; items: RepaymentLinkItem[] } | null
}
