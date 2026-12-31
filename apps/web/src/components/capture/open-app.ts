/** Hands an address to iOS (`shortcuts://…`): the page itself stays. */
export const openApp = (address: string) => window.location.assign(address)
