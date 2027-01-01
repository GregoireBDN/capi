import { router } from 'expo-router'
import { haptic } from '#/lib/haptics'

/** Leads to a page of Capi by its address, the web app's own. */
export function openPage(path: string) {
  haptic.open()
  router.push(path)
}

/** Opens one line of « Les comptes » in its half panel. */
export function openPart(
  params: { contactId: string } & ({ id: string } | { claim: string }),
) {
  haptic.open()
  router.push({ pathname: '/part', params })
}

/** A fuel month of « Les comptes » (#963), in its half panel. */
export function openFuel(contactId: string, month: string) {
  haptic.open()
  router.push({ pathname: '/essence', params: { contactId, month } })
}

/** « Voir le remboursement » with a person, in its half panel. */
export function openRefund(contactId: string) {
  haptic.open()
  router.push({ pathname: '/remboursement', params: { contactId } })
}

/** « Relier à son compte Capi » (#561), in its half panel. */
export function openLink(contactId: string) {
  haptic.open()
  router.push({ pathname: '/relier', params: { contactId } })
}

/** « Accepter » a request to link: « Alex, c’est qui ? ». */
export function openAccept(request: { id: string; fromName: string }) {
  haptic.open()
  router.push({
    pathname: '/relier',
    params: { request: request.id, from: request.fromName },
  })
}

/** « Demander » what a linked person still owes (#580). */
export function openRequest(contactId: string) {
  haptic.open()
  router.push({ pathname: '/demander', params: { contactId } })
}

/** A contact's editor (#1245), or a new contact without `id`. */
export function openContact(id?: string) {
  haptic.open()
  router.push({ pathname: '/contact', params: id ? { id } : {} })
}

/**
 * Their usual share (#1879), its page: the web's address. `from`: opened
 * from their page in « Remboursements », where ‹ leads back.
 */
export function openUsualShare(contactId: string, from?: 'owed') {
  openPage(`/settings/contacts/${contactId}${from ? `?from=${from}` : ''}`)
}

/** A category always shared with them, in its half panel; none: choose it. */
export function openCategoryShare(contactId: string, categoryId?: string) {
  haptic.open()
  router.push({
    pathname: '/partage',
    params: { contactId, ...(categoryId && { categoryId }) },
  })
}
