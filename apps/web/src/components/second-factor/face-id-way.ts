/**
 * The state of the « Face ID » way in « Double authentification » (#1288): how many
 * passkeys there are, a tap away from managing them, or « Ajouter ».
 */
export function faceIdWayState(passkeys: number, canManage: boolean) {
  if (passkeys > 0) {
    return {
      kind: 'count' as const,
      count: passkeys,
      label: `${passkeys} passkey${passkeys > 1 ? 's' : ''}, gérer`,
    }
  }
  return canManage
    ? { kind: 'add' as const, label: 'Ajouter' }
    : { kind: 'none' as const, label: 'Aucune clé' }
}
